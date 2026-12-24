import crypto from 'node:crypto';
import { createApiError } from '@cdi/shared';
import {
  LE99_CLIENT_EVENTS,
  LE99_ERROR_CODES,
  LE99_GAME_SLUG,
  LE99_SERVER_EVENTS,
  le99ContestScorePayloadSchema,
  le99CreateRoomPayloadSchema,
  le99HostKickPayloadSchema,
  le99HostSkipPayloadSchema,
  le99JoinRoomPayloadSchema,
  le99LeaveRoomPayloadSchema,
  le99PlayCardPayloadSchema,
  le99ReconnectPayloadSchema,
  le99RestartGamePayloadSchema,
  le99SetDifficultyPayloadSchema,
  le99StartGamePayloadSchema,
  type Le99Ack,
  type Le99ErrorCode,
  type Le99ReconnectSessionData,
  type Le99SessionData,
} from '@cdi/shared/le99';
import { telemetryEventSchema } from '@cdi/shared/telemetry';
import type { FastifyInstance } from 'fastify';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import type { AuthProfilesController } from '../auth-profiles/routes.js';
import type { AuthProfilesInternalService, ConnectedProfileSummary } from '../auth-profiles/service.js';
import type { TelemetryStore } from '../telemetry/telemetryStore.js';
import { createRoomRateLimiter, type SlidingWindowRule } from './rateLimiter.js';
import { createRoomManager, type RoomManager } from './roomManager.js';

export interface RoomsModuleOptions {
  readonly authProfiles?: AuthProfilesController;
  readonly authProfilesInternal?: AuthProfilesInternalService;
  readonly telemetryStore?: TelemetryStore;
  readonly maxRooms?: number;
  readonly maxPlayers?: number;
  readonly inactivityTimeoutMs?: number;
  readonly maxLifetimeMs?: number;
  readonly expiryWarningMs?: number;
  readonly reconnectGraceMs?: number;
  readonly hostRescueDelayMs?: number;
  readonly hostTransferDelayMs?: number;
  readonly sweepIntervalMs?: number;
  readonly lifecycleIntervalMs?: number;
  readonly createRoomRateLimit?: SlidingWindowRule;
  readonly joinRoomRateLimit?: SlidingWindowRule;
  readonly reconnectIpRateLimit?: SlidingWindowRule;
  readonly reconnectTokenRateLimit?: SlidingWindowRule;
  readonly actionRateLimit?: SlidingWindowRule;
  readonly contestRateLimit?: SlidingWindowRule;
  readonly now?: () => number;
  readonly rng?: () => number;
}

export interface RoomsRuntimeHandle {
  readonly io: SocketIOServer;
  readonly roomManager: RoomManager;
  readonly close: () => Promise<void>;
}

const DEFAULT_CREATE_LIMIT: SlidingWindowRule = { max: 12, windowMs: 60_000 };
const DEFAULT_JOIN_LIMIT: SlidingWindowRule = { max: 25, windowMs: 60_000 };
const DEFAULT_RECONNECT_IP_LIMIT: SlidingWindowRule = { max: 120, windowMs: 60_000 };
const DEFAULT_RECONNECT_TOKEN_LIMIT: SlidingWindowRule = { max: 10, windowMs: 30_000 };
const DEFAULT_ACTION_LIMIT: SlidingWindowRule = { max: 90, windowMs: 60_000 };
const DEFAULT_CONTEST_LIMIT: SlidingWindowRule = { max: 8, windowMs: 60_000 };

function sendAckError(
  ack: ((response: Le99Ack<never>) => void) | undefined,
  code: Le99ErrorCode,
  message: string,
): void {
  if (typeof ack === 'function') {
    ack({ ok: false, error: { code, message } });
  }
}

function sendAckOk<T>(ack: ((response: Le99Ack<T>) => void) | undefined, data: T): void {
  if (typeof ack === 'function') {
    ack({ ok: true, data });
  }
}

function normalizeIp(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.startsWith('::ffff:') ? trimmed.slice(7) : trimmed;
}

function isPrivateOrLoopbackIp(raw: string): boolean {
  const ip = normalizeIp(raw).toLowerCase();
  if (ip === '::1' || ip === 'localhost') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return true;
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  const a = Number.parseInt(parts[0] ?? '', 10);
  const b = Number.parseInt(parts[1] ?? '', 10);
  if (!Number.isInteger(a) || !Number.isInteger(b)) return false;
  if (a === 127 || a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function resolveClientIp(socket: Socket): string {
  const remote = socket.handshake.address || 'unknown';
  if (!isPrivateOrLoopbackIp(remote)) {
    return normalizeIp(remote);
  }
  const forwarded = socket.handshake.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[forwarded.length - 1] : forwarded;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const hops = raw
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    const rightmost = hops[hops.length - 1];
    if (rightmost) {
      return normalizeIp(rightmost);
    }
  }
  return normalizeIp(remote);
}

function mapZodIssueToErrorCode(
  eventName: string,
  path: readonly PropertyKey[],
): Le99ErrorCode {
  if (path.includes('pseudo')) {
    return LE99_ERROR_CODES.INVALID_PSEUDO;
  }
  if (path.includes('roomCode')) {
    return LE99_ERROR_CODES.INVALID_ROOM_CODE;
  }
  if (path.includes('difficulty')) {
    return LE99_ERROR_CODES.INVALID_DIFFICULTY;
  }
  void eventName;
  return LE99_ERROR_CODES.INVALID_PAYLOAD;
}

export function registerRoomsSocket(
  app: FastifyInstance,
  options: RoomsModuleOptions = {},
): RoomsRuntimeHandle {
  const io = new SocketIOServer(app.server, {
    path: '/socket.io',
    serveClient: false,
    transports: ['websocket', 'polling'],
  });

  const rateLimiter = createRoomRateLimiter({
    ...(options.now !== undefined ? { now: options.now } : {}),
  });

  function emitTelemetryBestEffort(rawEvent: unknown): void {
    const store = options.telemetryStore;
    if (!store) return;
    const parsed = telemetryEventSchema.safeParse(rawEvent);
    if (!parsed.success) {
      app.log.warn(
        `Événement télémétrie rooms invalide ignoré : ${parsed.error.issues[0]?.message ?? 'inconnu'}`,
      );
      return;
    }
    void store.appendEvents([parsed.data]).catch((err) => {
      const message = err instanceof Error ? err.message : 'erreur écriture télémétrie';
      app.log.warn(`Écriture télémétrie rooms ignorée : ${message}`);
    });
  }

  const roomManager = createRoomManager({
    ...(options.maxRooms !== undefined ? { maxRooms: options.maxRooms } : {}),
    ...(options.maxPlayers !== undefined ? { maxPlayers: options.maxPlayers } : {}),
    ...(options.inactivityTimeoutMs !== undefined
      ? { inactivityTimeoutMs: options.inactivityTimeoutMs }
      : {}),
    ...(options.maxLifetimeMs !== undefined ? { maxLifetimeMs: options.maxLifetimeMs } : {}),
    ...(options.expiryWarningMs !== undefined ? { expiryWarningMs: options.expiryWarningMs } : {}),
    ...(options.reconnectGraceMs !== undefined ? { reconnectGraceMs: options.reconnectGraceMs } : {}),
    ...(options.hostRescueDelayMs !== undefined
      ? { hostRescueDelayMs: options.hostRescueDelayMs }
      : {}),
    ...(options.hostTransferDelayMs !== undefined
      ? { hostTransferDelayMs: options.hostTransferDelayMs }
      : {}),
    ...(options.now !== undefined ? { now: options.now } : {}),
    ...(options.rng !== undefined ? { rng: options.rng } : {}),
    ...(options.authProfilesInternal !== undefined
      ? { authProfilesInternal: options.authProfilesInternal }
      : {}),
    onExpiryWarning: (payload) => {
      io.to(payload.roomCode).emit(LE99_SERVER_EVENTS.EXPIRY_WARNING, payload);
    },
    onRoomExpired: (payload) => {
      io.to(payload.roomCode).emit(LE99_SERVER_EVENTS.ROOM_EXPIRED, payload);
      io.in(payload.roomCode).socketsLeave(payload.roomCode);
    },
    onHostTransferred: (payload) => {
      const latestState = roomManager.getPublicState(payload.roomCode);
      if (latestState) {
        io.to(payload.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, latestState);
      }
      io.to(payload.roomCode).emit(LE99_SERVER_EVENTS.HOST_TRANSFERRED, payload);
    },
    onPlayerReconnected: (payload) => {
      io.to(payload.roomCode).emit(LE99_SERVER_EVENTS.PLAYER_RECONNECTED, payload);
    },
    onRescueStateChanged: (roomCode, publicState) => {
      io.to(roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, publicState);
    },
    onPlayerGraceExpired: (roomCode, _playerId, publicState, handsBySocket) => {
      if (publicState) {
        io.to(roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, publicState);
      }
      for (const item of handsBySocket) {
        io.to(item.socketId).emit(LE99_SERVER_EVENTS.HAND, item.payload);
      }
    },
    onRoomFinish: (ev) => {
      emitTelemetryBestEffort({
        event: 'room_finish',
        timestamp: ev.timestamp,
        gameSlug: LE99_GAME_SLUG,
        playerCount: ev.playerCount,
        duration_s: ev.duration_s,
      });
    },
    onRoomReconnect: (ev) => {
      emitTelemetryBestEffort({
        event: 'room_reconnect',
        timestamp: ev.timestamp,
        gameSlug: LE99_GAME_SLUG,
        success: ev.success,
        ...(ev.reconnect_ms !== undefined ? { reconnect_ms: ev.reconnect_ms } : {}),
      });
    },
    onLog: (level, message) => {
      app.log[level](message);
    },
  });

  const createLimit = options.createRoomRateLimit ?? DEFAULT_CREATE_LIMIT;
  const joinLimit = options.joinRoomRateLimit ?? DEFAULT_JOIN_LIMIT;
  const reconnectIpLimit = options.reconnectIpRateLimit ?? DEFAULT_RECONNECT_IP_LIMIT;
  const reconnectTokenLimit = options.reconnectTokenRateLimit ?? DEFAULT_RECONNECT_TOKEN_LIMIT;
  const actionLimit = options.actionRateLimit ?? DEFAULT_ACTION_LIMIT;
  const contestLimit = options.contestRateLimit ?? DEFAULT_CONTEST_LIMIT;
  const actionIpLimit: SlidingWindowRule = {
    max: actionLimit.max * 4,
    windowMs: actionLimit.windowMs,
  };
  const contestIpLimit: SlidingWindowRule = {
    max: contestLimit.max * 4,
    windowMs: contestLimit.windowMs,
  };

  const sweepTimer = setInterval(() => {
    roomManager.sweepLifecycle();
    rateLimiter.prune();
  }, options.sweepIntervalMs ?? 30_000);
  sweepTimer.unref();

  const lifecycleTimer = setInterval(() => {
    roomManager.sweepLifecycle();
  }, options.lifecycleIntervalMs ?? 1_000);
  lifecycleTimer.unref();

  async function resolveConnectedProfile(socket: Socket): Promise<ConnectedProfileSummary | null> {
    const getSession = options.authProfiles?.getSessionUserFromCookieHeader;
    const internal = options.authProfilesInternal;
    if (!getSession || !internal) {
      return null;
    }
    try {
      const cookieHeader = socket.handshake.headers.cookie;
      const user = await getSession(typeof cookieHeader === 'string' ? cookieHeader : undefined);
      if (!user?.id) {
        return null;
      }
      return await internal.getConnectedProfile(user.id);
    } catch {
      // Dégradation propre en invité si cdi-db ou auth-profiles est indisponible.
      return null;
    }
  }

  io.on('connection', (socket) => {
    const clientIp = resolveClientIp(socket);
    let cachedProfilePromise: Promise<ConnectedProfileSummary | null> | null = null;

    const getProfileOnce = (): Promise<ConnectedProfileSummary | null> => {
      if (!cachedProfilePromise) {
        cachedProfilePromise = resolveConnectedProfile(socket);
      }
      return cachedProfilePromise;
    };

    const emitLeaveBroadcast = (
      left: ReturnType<RoomManager['detachSocketFromPreviousRoom']>,
      skipSocketLeaveRoomCode?: string,
    ) => {
      if (!left) return;
      if (left.roomCode !== skipSocketLeaveRoomCode) {
        void socket.leave(left.roomCode);
      }
      if (!left.roomDeleted && left.publicState) {
        io.to(left.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, left.publicState);
        for (const item of left.handsBySocket) {
          io.to(item.socketId).emit(LE99_SERVER_EVENTS.HAND, item.payload);
        }
      }
    };

    socket.on(LE99_CLIENT_EVENTS.CREATE_ROOM, async (rawPayload: unknown, ack?: (res: Le99Ack<Le99SessionData>) => void) => {
      if (!rateLimiter.consume('create', clientIp, createLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de créations de salon. Réessaie dans un instant.');
        return;
      }

      const parsed = le99CreateRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const code = mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.CREATE_ROOM, issue?.path ?? []);
        sendAckError(ack, code, issue?.message ?? 'Paramètres de création invalides.');
        return;
      }

      const connectedProfile = await getProfileOnce();
      if (!socket.connected) {
        return;
      }
      const result = roomManager.createRoom({
        pseudo: parsed.data.pseudo,
        difficulty: parsed.data.difficulty,
        socketId: socket.id,
        connectedProfile,
      });

      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        return;
      }

      emitLeaveBroadcast(result.data.previousLeave, result.data.room.roomCode);
      await socket.join(result.data.room.roomCode);
      const currentBinding = roomManager.getSocketBinding(socket.id);
      const latestState = roomManager.getPublicState(result.data.room.roomCode);
      if (
        !socket.connected ||
        !currentBinding ||
        currentBinding.roomCode !== result.data.room.roomCode ||
        currentBinding.playerId !== result.data.player.playerId ||
        !latestState
      ) {
        return;
      }
      sendAckOk(ack, {
        roomCode: result.data.room.roomCode,
        playerId: result.data.player.playerId,
        reconnectToken: result.data.player.reconnectToken,
        pseudo: result.data.player.pseudo,
        state: latestState,
      });
      io.to(result.data.room.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, latestState);
    });

    socket.on(LE99_CLIENT_EVENTS.JOIN_ROOM, async (rawPayload: unknown, ack?: (res: Le99Ack<Le99SessionData>) => void) => {
      if (!rateLimiter.consume('join', clientIp, joinLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de tentatives. Réessaie dans un instant.');
        return;
      }

      const parsed = le99JoinRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const code = mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.JOIN_ROOM, issue?.path ?? []);
        sendAckError(ack, code, issue?.message ?? 'Impossible de rejoindre ce salon.');
        return;
      }

      const connectedProfile = await getProfileOnce();
      if (!socket.connected) {
        return;
      }
      const result = roomManager.joinRoom({
        roomCode: parsed.data.roomCode,
        pseudo: parsed.data.pseudo,
        socketId: socket.id,
        connectedProfile,
      });

      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        return;
      }

      emitLeaveBroadcast(result.data.previousLeave, result.data.room.roomCode);
      await socket.join(result.data.room.roomCode);
      const currentBinding = roomManager.getSocketBinding(socket.id);
      const latestState = roomManager.getPublicState(result.data.room.roomCode);
      if (
        !socket.connected ||
        !currentBinding ||
        currentBinding.roomCode !== result.data.room.roomCode ||
        currentBinding.playerId !== result.data.player.playerId ||
        !latestState
      ) {
        return;
      }
      sendAckOk(ack, {
        roomCode: result.data.room.roomCode,
        playerId: result.data.player.playerId,
        reconnectToken: result.data.player.reconnectToken,
        pseudo: result.data.player.pseudo,
        state: latestState,
      });
      io.to(result.data.room.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, latestState);
    });

    socket.on(
      LE99_CLIENT_EVENTS.RECONNECT,
      async (rawPayload: unknown, ack?: (res: Le99Ack<Le99ReconnectSessionData>) => void) => {
        if (!rateLimiter.consume('reconnect_ip', clientIp, reconnectIpLimit)) {
          sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de tentatives. Réessaie dans un instant.');
          return;
        }

        const parsed = le99ReconnectPayloadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          sendAckError(
            ack,
            mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.RECONNECT, issue?.path ?? []),
            issue?.message ?? 'Reconnexion impossible.',
          );
          return;
        }

        const tokenHashKey = crypto
          .createHash('sha256')
          .update(parsed.data.reconnectToken, 'utf8')
          .digest('hex')
          .slice(0, 16);
        if (!rateLimiter.consume('reconnect_token', `${parsed.data.roomCode}:${tokenHashKey}`, reconnectTokenLimit)) {
          sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de tentatives. Réessaie dans un instant.');
          return;
        }

        // Validation en lecture seule avant await socket.join : aucune mutation d'état,
        // aucune expulsion multi-onglets, aucun reset de grâce 120 s ni télémétrie OKR-3
        // si le socket coupe ou est supplanté pendant la jointure.
        const check = roomManager.canReconnect({
          roomCode: parsed.data.roomCode,
          reconnectToken: parsed.data.reconnectToken,
        });
        if (!check.ok) {
          sendAckError(ack, check.code, check.message);
          return;
        }
        if (!socket.connected) {
          return;
        }

        await socket.join(check.data.roomCode);
        if (!socket.connected) {
          void socket.leave(check.data.roomCode);
          return;
        }

        const result = roomManager.reconnectPlayer({
          roomCode: parsed.data.roomCode,
          reconnectToken: parsed.data.reconnectToken,
          socketId: socket.id,
        });
        if (!result.ok) {
          void socket.leave(check.data.roomCode);
          sendAckError(ack, result.code, result.message);
          return;
        }

        // Toutes les étapes ci-dessous sont synchrones : aucun await entre mutation,
        // expulsion de l'ancien onglet, ack, main privée et diffusion room:state.
        if (result.data.evictedSocketId) {
          const oldSocket = io.sockets.sockets.get(result.data.evictedSocketId);
          if (oldSocket) {
            oldSocket.emit(LE99_SERVER_EVENTS.SESSION_EVICTED, {
              roomCode: result.data.room.roomCode,
              reason: 'multi_tab',
              message: 'Session reprise sur un autre onglet.',
            });
            void oldSocket.leave(result.data.room.roomCode);
            oldSocket.disconnect(true);
          }
        }

        emitLeaveBroadcast(result.data.previousLeave, result.data.room.roomCode);

        sendAckOk(ack, {
          roomCode: result.data.room.roomCode,
          playerId: result.data.player.playerId,
          reconnectToken: result.data.player.reconnectToken,
          pseudo: result.data.player.pseudo,
          state: result.data.publicState,
          hand: result.data.hand,
          reconnect_ms: result.data.reconnect_ms,
        });
        if (result.data.hand) {
          socket.emit(LE99_SERVER_EVENTS.HAND, result.data.hand);
        }
        io.to(result.data.room.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, result.data.publicState);
      },
    );

    socket.on(LE99_CLIENT_EVENTS.SET_DIFFICULTY, (rawPayload: unknown, ack?: (res: Le99Ack<{ ok: true }>) => void) => {
      if (!rateLimiter.consume('action_ip', clientIp, actionIpLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const parsed = le99SetDifficultyPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        sendAckError(ack, mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.SET_DIFFICULTY, issue?.path ?? []), issue?.message ?? 'Difficulté invalide.');
        return;
      }
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding || binding.roomCode !== parsed.data.roomCode) {
        sendAckError(ack, LE99_ERROR_CODES.UNAUTHORIZED, "Tu n'es pas dans ce salon.");
        return;
      }
      if (!rateLimiter.consume('action', `${binding.roomCode}:${binding.playerId}`, actionLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const result = roomManager.setDifficulty({
        roomCode: binding.roomCode,
        playerId: binding.playerId,
        difficulty: parsed.data.difficulty,
      });
      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        return;
      }
      sendAckOk(ack, { ok: true });
      io.to(binding.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, result.data);
    });

    socket.on(LE99_CLIENT_EVENTS.START_GAME, (rawPayload: unknown, ack?: (res: Le99Ack<{ ok: true }>) => void) => {
      if (!rateLimiter.consume('action_ip', clientIp, actionIpLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const parsed = le99StartGamePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        sendAckError(ack, mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.START_GAME, issue?.path ?? []), issue?.message ?? 'Requête invalide.');
        return;
      }
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding || binding.roomCode !== parsed.data.roomCode) {
        sendAckError(ack, LE99_ERROR_CODES.UNAUTHORIZED, "Tu n'es pas dans ce salon.");
        return;
      }
      if (!rateLimiter.consume('action', `${binding.roomCode}:${binding.playerId}`, actionLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const result = roomManager.startGame({
        roomCode: binding.roomCode,
        playerId: binding.playerId,
      });
      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        return;
      }
      sendAckOk(ack, { ok: true });
      io.to(binding.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, result.data.publicState);
      // INV-4: projection stricte de chaque main uniquement vers son socket destinataire.
      for (const item of result.data.handsBySocket) {
        io.to(item.socketId).emit(LE99_SERVER_EVENTS.HAND, item.payload);
      }
    });

    socket.on(LE99_CLIENT_EVENTS.RESTART_GAME, (rawPayload: unknown, ack?: (res: Le99Ack<{ ok: true }>) => void) => {
      if (!rateLimiter.consume('action_ip', clientIp, actionIpLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const parsed = le99RestartGamePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        sendAckError(ack, mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.RESTART_GAME, issue?.path ?? []), issue?.message ?? 'Requête invalide.');
        return;
      }
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding || binding.roomCode !== parsed.data.roomCode) {
        sendAckError(ack, LE99_ERROR_CODES.UNAUTHORIZED, "Tu n'es pas dans ce salon.");
        return;
      }
      if (!rateLimiter.consume('action', `${binding.roomCode}:${binding.playerId}`, actionLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const result = roomManager.restartGame({
        roomCode: binding.roomCode,
        playerId: binding.playerId,
      });
      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        return;
      }
      sendAckOk(ack, { ok: true });
      io.to(binding.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, result.data.publicState);
      for (const item of result.data.handsBySocket) {
        io.to(item.socketId).emit(LE99_SERVER_EVENTS.HAND, item.payload);
      }
    });

    socket.on(LE99_CLIENT_EVENTS.PLAY_CARD, (rawPayload: unknown, ack?: (res: Le99Ack<{ ok: true }>) => void) => {
      if (!rateLimiter.consume('action_ip', clientIp, actionIpLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const parsed = le99PlayCardPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        sendAckError(ack, mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.PLAY_CARD, issue?.path ?? []), issue?.message ?? 'Coup invalide.');
        return;
      }
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding || binding.roomCode !== parsed.data.roomCode) {
        sendAckError(ack, LE99_ERROR_CODES.UNAUTHORIZED, "Tu n'es pas dans ce salon.");
        return;
      }
      if (!rateLimiter.consume('action', `${binding.roomCode}:${binding.playerId}`, actionLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const result = roomManager.playCard({
        roomCode: binding.roomCode,
        playerId: binding.playerId,
        turnId: parsed.data.turnId,
        actionId: parsed.data.actionId,
        cardId: parsed.data.cardId,
        ...(parsed.data.jackChoice !== undefined ? { jackChoice: parsed.data.jackChoice } : {}),
      });
      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        socket.emit(LE99_SERVER_EVENTS.ROOM_ERROR, createApiError(result.code, result.message));
        return;
      }
      sendAckOk(ack, { ok: true });
      io.to(binding.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, result.data.publicState);
      for (const item of result.data.handsBySocket) {
        io.to(item.socketId).emit(LE99_SERVER_EVENTS.HAND, item.payload);
      }
    });

    socket.on(LE99_CLIENT_EVENTS.CONTEST_SCORE, (rawPayload: unknown, ack?: (res: Le99Ack<{ ok: true }>) => void) => {
      if (!rateLimiter.consume('contest_ip', clientIp, contestIpLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Attends un instant avant de contester à nouveau.');
        return;
      }
      const parsed = le99ContestScorePayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        sendAckError(ack, mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.CONTEST_SCORE, issue?.path ?? []), issue?.message ?? 'Contestation invalide.');
        return;
      }
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding || binding.roomCode !== parsed.data.roomCode) {
        sendAckError(ack, LE99_ERROR_CODES.UNAUTHORIZED, "Tu n'es pas dans ce salon.");
        return;
      }
      if (!rateLimiter.consume('contest', `${binding.roomCode}:${binding.playerId}`, contestLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Attends un instant avant de contester à nouveau.');
        return;
      }
      const result = roomManager.contestScore({
        roomCode: binding.roomCode,
        playerId: binding.playerId,
        actionId: parsed.data.actionId,
      });
      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        return;
      }
      sendAckOk(ack, { ok: true });
      io.to(binding.roomCode).emit(LE99_SERVER_EVENTS.SCORE_CONTESTED, result.data.payload);
    });

    socket.on(LE99_CLIENT_EVENTS.HOST_SKIP, (rawPayload: unknown, ack?: (res: Le99Ack<{ ok: true }>) => void) => {
      if (!rateLimiter.consume('action_ip', clientIp, actionIpLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const parsed = le99HostSkipPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        sendAckError(
          ack,
          mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.HOST_SKIP, issue?.path ?? []),
          issue?.message ?? 'Requête invalide.',
        );
        return;
      }
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding || binding.roomCode !== parsed.data.roomCode) {
        sendAckError(ack, LE99_ERROR_CODES.UNAUTHORIZED, "Tu n'es pas dans ce salon.");
        return;
      }
      if (!rateLimiter.consume('action', `${binding.roomCode}:${binding.playerId}`, actionLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const result = roomManager.hostSkipPlayer({
        roomCode: binding.roomCode,
        hostPlayerId: binding.playerId,
        targetPlayerId: parsed.data.targetPlayerId,
        turnId: parsed.data.turnId,
        actionId: parsed.data.actionId,
      });
      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        return;
      }
      sendAckOk(ack, { ok: true });
      io.to(binding.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, result.data.publicState);
    });

    socket.on(LE99_CLIENT_EVENTS.HOST_KICK, (rawPayload: unknown, ack?: (res: Le99Ack<{ ok: true }>) => void) => {
      if (!rateLimiter.consume('action_ip', clientIp, actionIpLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const parsed = le99HostKickPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        sendAckError(
          ack,
          mapZodIssueToErrorCode(LE99_CLIENT_EVENTS.HOST_KICK, issue?.path ?? []),
          issue?.message ?? 'Requête invalide.',
        );
        return;
      }
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding || binding.roomCode !== parsed.data.roomCode) {
        sendAckError(ack, LE99_ERROR_CODES.UNAUTHORIZED, "Tu n'es pas dans ce salon.");
        return;
      }
      if (!rateLimiter.consume('action', `${binding.roomCode}:${binding.playerId}`, actionLimit)) {
        sendAckError(ack, LE99_ERROR_CODES.RATE_LIMIT_EXCEEDED, 'Trop de requêtes. Ralentis un peu.');
        return;
      }
      const result = roomManager.hostKickPlayer({
        roomCode: binding.roomCode,
        hostPlayerId: binding.playerId,
        targetPlayerId: parsed.data.targetPlayerId,
        actionId: parsed.data.actionId,
      });
      if (!result.ok) {
        sendAckError(ack, result.code, result.message);
        return;
      }
      if (result.data.evictedSocketId) {
        const kickedSocket = io.sockets.sockets.get(result.data.evictedSocketId);
        if (kickedSocket) {
          kickedSocket.emit(LE99_SERVER_EVENTS.SESSION_EVICTED, {
            roomCode: binding.roomCode,
            reason: 'kicked',
            message: "Tu as été retiré du salon par l'hôte.",
          });
          kickedSocket.disconnect(true);
        }
      }
      sendAckOk(ack, { ok: true });
      io.to(binding.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, result.data.publicState);
      for (const item of result.data.handsBySocket) {
        io.to(item.socketId).emit(LE99_SERVER_EVENTS.HAND, item.payload);
      }
    });

    socket.on(LE99_CLIENT_EVENTS.LEAVE_ROOM, (rawPayload: unknown, ack?: (res: Le99Ack<{ ok: true }>) => void) => {
      const parsed = le99LeaveRoomPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        sendAckError(ack, LE99_ERROR_CODES.INVALID_PAYLOAD, 'Requête invalide.');
        return;
      }
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding || binding.roomCode !== parsed.data.roomCode) {
        sendAckOk(ack, { ok: true });
        return;
      }
      const left = roomManager.leaveRoom({
        roomCode: binding.roomCode,
        playerId: binding.playerId,
      });
      if (!left.ok) {
        sendAckOk(ack, { ok: true });
        return;
      }
      sendAckOk(ack, { ok: true });
      emitLeaveBroadcast(left.data);
    });

    socket.on('disconnect', () => {
      const disconnected = roomManager.handleSocketDisconnect(socket.id);
      if (disconnected) {
        io.to(disconnected.roomCode).emit(LE99_SERVER_EVENTS.ROOM_STATE, disconnected.publicState);
      }
    });
  });

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) {
      return;
    }
    closed = true;
    clearInterval(sweepTimer);
    clearInterval(lifecycleTimer);
    await new Promise<void>((resolve) => {
      void io.close(() => resolve());
    });
  };

  app.addHook('onClose', async () => {
    await close();
  });

  return {
    io,
    roomManager,
    close,
  };
}
