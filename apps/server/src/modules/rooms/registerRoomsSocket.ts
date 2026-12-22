import { createApiError } from '@cdi/shared';
import {
  LE99_CLIENT_EVENTS,
  LE99_ERROR_CODES,
  LE99_SERVER_EVENTS,
  le99ContestScorePayloadSchema,
  le99CreateRoomPayloadSchema,
  le99JoinRoomPayloadSchema,
  le99LeaveRoomPayloadSchema,
  le99PlayCardPayloadSchema,
  le99RestartGamePayloadSchema,
  le99SetDifficultyPayloadSchema,
  le99StartGamePayloadSchema,
  type Le99Ack,
  type Le99ErrorCode,
  type Le99SessionData,
} from '@cdi/shared/le99';
import type { FastifyInstance } from 'fastify';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import type { AuthProfilesController } from '../auth-profiles/routes.js';
import type { AuthProfilesInternalService, ConnectedProfileSummary } from '../auth-profiles/service.js';
import { createRoomRateLimiter, type SlidingWindowRule } from './rateLimiter.js';
import { createRoomManager, type RoomManager } from './roomManager.js';

export interface RoomsModuleOptions {
  readonly authProfiles?: AuthProfilesController;
  readonly authProfilesInternal?: AuthProfilesInternalService;
  readonly maxRooms?: number;
  readonly maxPlayers?: number;
  readonly inactivityTimeoutMs?: number;
  readonly maxLifetimeMs?: number;
  readonly expiryWarningMs?: number;
  readonly sweepIntervalMs?: number;
  readonly createRoomRateLimit?: SlidingWindowRule;
  readonly joinRoomRateLimit?: SlidingWindowRule;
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

function resolveClientIp(socket: Socket): string {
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

  const roomManager = createRoomManager({
    ...(options.maxRooms !== undefined ? { maxRooms: options.maxRooms } : {}),
    ...(options.maxPlayers !== undefined ? { maxPlayers: options.maxPlayers } : {}),
    ...(options.inactivityTimeoutMs !== undefined
      ? { inactivityTimeoutMs: options.inactivityTimeoutMs }
      : {}),
    ...(options.maxLifetimeMs !== undefined ? { maxLifetimeMs: options.maxLifetimeMs } : {}),
    ...(options.expiryWarningMs !== undefined ? { expiryWarningMs: options.expiryWarningMs } : {}),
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
    onLog: (level, message) => {
      app.log[level](message);
    },
  });

  const createLimit = options.createRoomRateLimit ?? DEFAULT_CREATE_LIMIT;
  const joinLimit = options.joinRoomRateLimit ?? DEFAULT_JOIN_LIMIT;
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
    roomManager.sweepExpiredRooms();
    rateLimiter.prune();
  }, options.sweepIntervalMs ?? 30_000);
  sweepTimer.unref();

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

    const emitLeaveBroadcast = (left: ReturnType<RoomManager['detachSocketFromPreviousRoom']>) => {
      if (!left) return;
      void socket.leave(left.roomCode);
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

      emitLeaveBroadcast(result.data.previousLeave);
      await socket.join(result.data.room.roomCode);
      const latestState = roomManager.getPublicState(result.data.room.roomCode);
      if (!socket.connected || !latestState) {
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

      emitLeaveBroadcast(result.data.previousLeave);
      await socket.join(result.data.room.roomCode);
      const latestState = roomManager.getPublicState(result.data.room.roomCode);
      if (!socket.connected || !latestState) {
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
