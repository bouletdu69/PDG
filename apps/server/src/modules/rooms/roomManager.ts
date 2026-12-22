import crypto from 'node:crypto';
import {
  LE99_ERROR_CODES,
  LE99_EXPIRY_WARNING_MS,
  LE99_GAME_SLUG,
  LE99_INACTIVITY_TIMEOUT_MS,
  LE99_MAX_LIFETIME_MS,
  LE99_MAX_PLAYERS,
  LE99_MAX_ROOMS,
  LE99_MIN_PLAYERS,
  LE99_PROTOCOL_VERSION,
  LE99_RECONNECT_GRACE_MS,
  LE99_ROOM_CODE_ALPHABET,
  type Le99Difficulty,
  type Le99ErrorCode,
  type Le99ExpiryWarningPayload,
  type Le99HandPayload,
  type Le99JackChoice,
  type Le99PublicPlayer,
  type Le99PublicRoomState,
  type Le99RoomExpiredPayload,
  type Le99RoomPhase,
  type Le99ScoreContestedPayload,
} from '@cdi/shared/le99';
import {
  computeContestPenalty,
  createInitialRoundState,
  getCurrentPlayerId,
  playCard as playEngineCard,
  removePlayerFromRound,
  type Le99EngineState,
  type RngFn,
} from '@cdi/shared/le99-engine';
import { DEFAULT_AVATAR_ID, type AvatarId } from '@cdi/shared/profile-client';
import type { AuthProfilesInternalService, ConnectedProfileSummary } from '../auth-profiles/service.js';

export const MAX_PROCESSED_ACTIONS_PER_ROOM = 200;

export interface RoomPlayerRecord {
  readonly playerId: string;
  readonly pseudo: string;
  readonly avatarId: AvatarId;
  readonly joinedAtMs: number;
  readonly isAuthenticated: boolean;
  /** Jamais projeté dans `room:state` (`INV-4`). */
  readonly userId: string | null;
  /** Jamais projeté dans `room:state` (préparé pour `4.2`). */
  readonly reconnectToken: string;
  socketId: string | null;
  isConnected: boolean;
  disconnectedAtMs: number | null;
  graceExpiresAtMs: number | null;
  turnStartedAtMs: number | null;
  hostTransferAtMs: number | null;
}

export interface RoomRecord {
  readonly roomCode: string;
  readonly createdAtMs: number;
  lastActivityAtMs: number;
  phase: Le99RoomPhase;
  difficulty: Le99Difficulty;
  readonly players: RoomPlayerRecord[];
  hostPlayerId: string | null;
  engine: Le99EngineState | null;
  roundNumber: number;
  startedAtMs: number | null;
  finishedAtMs: number | null;
  expiryWarningSentReason: 'inactivity' | 'max_lifetime' | null;
  readonly processedActionIds: Set<string>;
}

export type RoomManagerResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly code: Le99ErrorCode; readonly message: string };

export interface RoomManagerOptions {
  readonly maxRooms?: number;
  readonly maxPlayers?: number;
  readonly minPlayers?: number;
  readonly inactivityTimeoutMs?: number;
  readonly maxLifetimeMs?: number;
  readonly expiryWarningMs?: number;
  readonly now?: () => number;
  readonly rng?: RngFn;
  readonly authProfilesInternal?: AuthProfilesInternalService;
  readonly onExpiryWarning?: (payload: Le99ExpiryWarningPayload) => void;
  readonly onRoomExpired?: (payload: Le99RoomExpiredPayload) => void;
  readonly onLog?: (level: 'info' | 'warn' | 'error', message: string) => void;
}

export interface CreateRoomResult {
  readonly room: RoomRecord;
  readonly player: RoomPlayerRecord;
  readonly publicState: Le99PublicRoomState;
  readonly previousLeave: LeaveRoomResult | null;
}

export interface JoinRoomResult {
  readonly room: RoomRecord;
  readonly player: RoomPlayerRecord;
  readonly publicState: Le99PublicRoomState;
  readonly previousLeave: LeaveRoomResult | null;
}

export interface PlayCardResult {
  readonly room: RoomRecord;
  readonly publicState: Le99PublicRoomState;
  readonly handsBySocket: ReadonlyArray<{ readonly socketId: string; readonly payload: Le99HandPayload }>;
  readonly roundFinished: boolean;
}

export interface ContestScoreResult {
  readonly room: RoomRecord;
  readonly payload: Le99ScoreContestedPayload;
}

export interface LeaveRoomResult {
  readonly roomCode: string;
  readonly roomDeleted: boolean;
  readonly publicState: Le99PublicRoomState | null;
  readonly handsBySocket: ReadonlyArray<{ readonly socketId: string; readonly payload: Le99HandPayload }>;
}

export interface DisconnectResult {
  readonly roomCode: string;
  readonly playerId: string;
  readonly publicState: Le99PublicRoomState;
}

function generateRoomCode(existing: ReadonlyMap<string, RoomRecord>): string {
  const alphabetLen = LE99_ROOM_CODE_ALPHABET.length;
  for (const length of [4, 5, 6]) {
    for (let attempt = 0; attempt < 64; attempt += 1) {
      let code = '';
      for (let i = 0; i < length; i += 1) {
        const idx = crypto.randomInt(0, alphabetLen);
        code += LE99_ROOM_CODE_ALPHABET[idx] ?? 'A';
      }
      if (!existing.has(code)) {
        return code;
      }
    }
  }
  throw new Error('Impossible de générer un code salon unique.');
}

function deduplicatePseudo(basePseudo: string, players: readonly RoomPlayerRecord[]): string {
  const existingLower = new Set(players.map((p) => p.pseudo.toLowerCase()));
  if (!existingLower.has(basePseudo.toLowerCase())) {
    return basePseudo;
  }
  for (let suffix = 2; suffix < 99; suffix += 1) {
    const suffixText = ` ${suffix}`;
    const maxBase = Math.max(1, 16 - suffixText.length);
    const trimmedBase = basePseudo.slice(0, maxBase).trimEnd();
    const candidate = `${trimmedBase}${suffixText}`;
    if (!existingLower.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${basePseudo.slice(0, 12)} 99`;
}

function computeExpiryMeta(
  room: RoomRecord,
  inactivityTimeoutMs: number,
  maxLifetimeMs: number,
): { readonly expiresAtMs: number; readonly reason: 'inactivity' | 'max_lifetime' } {
  const inactivityDeadline = room.lastActivityAtMs + inactivityTimeoutMs;
  const maxLifetimeDeadline = room.createdAtMs + maxLifetimeMs;
  if (maxLifetimeDeadline <= inactivityDeadline) {
    return { expiresAtMs: maxLifetimeDeadline, reason: 'max_lifetime' };
  }
  return { expiresAtMs: inactivityDeadline, reason: 'inactivity' };
}

/**
 * Projection publique par liste blanche stricte (`INV-4` / `OQ-3`) :
 * aucun spread d'objet interne pour interdire toute fuite de `currentTotal`,
 * `hands`, `deck`, `discard`, `userId`, `email` ou `reconnectToken`.
 */
export function projectPublicRoomState(
  room: RoomRecord,
  inactivityTimeoutMs = LE99_INACTIVITY_TIMEOUT_MS,
  maxLifetimeMs = LE99_MAX_LIFETIME_MS,
): Le99PublicRoomState {
  const engine = room.engine;
  const players: Le99PublicPlayer[] = room.players.map((player) => ({
    playerId: player.playerId,
    pseudo: player.pseudo,
    avatarId: player.avatarId,
    isHost: room.hostPlayerId === player.playerId,
    isConnected: player.isConnected,
    handCount: engine ? (engine.hands[player.playerId]?.length ?? 0) : 0,
    isAuthenticated: player.isAuthenticated,
  }));

  const currentTurnPlayerId = engine ? getCurrentPlayerId(engine) : null;
  const lastMove = engine?.lastMove
    ? {
        playerId: engine.lastMove.playerId,
        playerPseudo: engine.lastMove.playerPseudo,
        card: {
          id: engine.lastMove.card.id,
          suit: engine.lastMove.card.suit,
          rank: engine.lastMove.card.rank,
        },
        ...(engine.lastMove.jackChoice !== undefined
          ? { jackChoice: engine.lastMove.jackChoice }
          : {}),
        effect: engine.lastMove.effect,
        message: engine.lastMove.message,
        deckRecycled: engine.lastMove.deckRecycled,
        playedAt: engine.lastMove.playedAt,
      }
    : null;

  const { expiresAtMs } = computeExpiryMeta(room, inactivityTimeoutMs, maxLifetimeMs);

  return {
    protocolVersion: LE99_PROTOCOL_VERSION,
    roomCode: room.roomCode,
    gameSlug: LE99_GAME_SLUG,
    phase: room.phase,
    difficulty: room.difficulty,
    players,
    minPlayers: LE99_MIN_PLAYERS,
    maxPlayers: LE99_MAX_PLAYERS,
    playerOrder: engine ? engine.playerOrder.slice() : room.players.map((p) => p.playerId),
    currentTurnPlayerId,
    turnId: engine ? engine.turnId : 0,
    direction: engine ? engine.direction : 1,
    deckCount: engine ? engine.deck.length : 0,
    discardCount: engine ? engine.discard.length : 0,
    topDiscard: engine?.topDiscard
      ? {
          id: engine.topDiscard.id,
          suit: engine.topDiscard.suit,
          rank: engine.topDiscard.rank,
        }
      : null,
    lastMove,
    winnerPlayerId: engine?.winnerPlayerId ?? null,
    hostPlayerId: room.hostPlayerId,
    roundNumber: room.roundNumber,
    startedAt: room.startedAtMs !== null ? new Date(room.startedAtMs).toISOString() : null,
    finishedAt: room.finishedAtMs !== null ? new Date(room.finishedAtMs).toISOString() : null,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

export function projectPrivateHands(
  room: RoomRecord,
  targetPlayerIds?: readonly string[],
): Array<{ readonly socketId: string; readonly payload: Le99HandPayload }> {
  const engine = room.engine;
  if (!engine) {
    return [];
  }
  const allowSet = targetPlayerIds ? new Set(targetPlayerIds) : null;
  const output: Array<{ readonly socketId: string; readonly payload: Le99HandPayload }> = [];
  for (const player of room.players) {
    if (!player.isConnected || !player.socketId) {
      continue;
    }
    if (allowSet && !allowSet.has(player.playerId)) {
      continue;
    }
    const cards = (engine.hands[player.playerId] ?? []).map((card) => ({
      id: card.id,
      suit: card.suit,
      rank: card.rank,
    }));
    output.push({
      socketId: player.socketId,
      payload: {
        roomCode: room.roomCode,
        turnId: engine.turnId,
        cards,
      },
    });
  }
  return output;
}

export function createRoomManager(options: RoomManagerOptions = {}) {
  const maxRooms = options.maxRooms ?? LE99_MAX_ROOMS;
  const maxPlayers = options.maxPlayers ?? LE99_MAX_PLAYERS;
  const minPlayers = options.minPlayers ?? LE99_MIN_PLAYERS;
  const inactivityTimeoutMs = options.inactivityTimeoutMs ?? LE99_INACTIVITY_TIMEOUT_MS;
  const maxLifetimeMs = options.maxLifetimeMs ?? LE99_MAX_LIFETIME_MS;
  const expiryWarningMs = options.expiryWarningMs ?? LE99_EXPIRY_WARNING_MS;
  const now = options.now ?? (() => Date.now());
  const rng = options.rng ?? Math.random;
  const log = options.onLog ?? (() => {});

  const rooms = new Map<string, RoomRecord>();
  const socketIndex = new Map<string, { readonly roomCode: string; readonly playerId: string }>();

  function makeActionKey(kind: 'play' | 'contest', playerId: string, actionId: string): string {
    return `${kind}:${playerId}:${actionId}`;
  }

  function rememberActionKey(room: RoomRecord, actionKey: string): boolean {
    if (room.processedActionIds.has(actionKey)) {
      return false;
    }
    if (room.processedActionIds.size >= MAX_PROCESSED_ACTIONS_PER_ROOM) {
      const oldest = room.processedActionIds.values().next().value;
      if (oldest !== undefined) {
        room.processedActionIds.delete(oldest);
      }
    }
    room.processedActionIds.add(actionKey);
    return true;
  }

  function touchActivity(room: RoomRecord, currentMs: number): void {
    room.lastActivityAtMs = currentMs;
    if (room.expiryWarningSentReason === 'inactivity') {
      room.expiryWarningSentReason = null;
    }
  }

  function isRoomExpired(room: RoomRecord, currentMs: number): 'inactivity' | 'max_lifetime' | null {
    if (currentMs - room.createdAtMs >= maxLifetimeMs) {
      return 'max_lifetime';
    }
    if (currentMs - room.lastActivityAtMs >= inactivityTimeoutMs) {
      return 'inactivity';
    }
    return null;
  }

  function deleteRoom(roomCode: string): void {
    const room = rooms.get(roomCode);
    if (!room) {
      return;
    }
    for (const player of room.players) {
      if (player.socketId) {
        socketIndex.delete(player.socketId);
      }
    }
    rooms.delete(roomCode);
  }

  function transferHostToOldestConnected(room: RoomRecord, excludePlayerId?: string): string | null {
    const candidates = room.players
      .filter((player) => player.isConnected && player.playerId !== excludePlayerId)
      .sort((a, b) => a.joinedAtMs - b.joinedAtMs);
    const nextHost = candidates[0] ?? null;
    room.hostPlayerId = nextHost ? nextHost.playerId : null;
    return room.hostPlayerId;
  }

  function markActiveTurnStarted(room: RoomRecord, currentMs: number): void {
    if (!room.engine || room.phase !== 'playing') {
      return;
    }
    const currentTurnPlayerId = getCurrentPlayerId(room.engine);
    for (const player of room.players) {
      if (player.playerId === currentTurnPlayerId) {
        player.turnStartedAtMs = currentMs;
      } else {
        player.turnStartedAtMs = null;
      }
    }
  }

  function archiveFinishedRoundBestEffort(
    room: RoomRecord,
    outcome: 'exact_99' | 'finish',
    finishedAtMs: number,
  ): void {
    const internal = options.authProfilesInternal;
    if (!internal) {
      return;
    }
    const order = room.engine?.playerOrder ?? [];
    const orderSet = new Set(order);
    const duration_s =
      room.startedAtMs !== null
        ? Math.max(0, Math.min(86_400, Math.round((finishedAtMs - room.startedAtMs) / 1000)))
        : 0;
    const playerCount = Math.max(1, Math.min(20, order.length));
    const clientSessionId = `room:${room.roomCode}:r${room.roundNumber}`.slice(0, 80);
    const playedAt = new Date(finishedAtMs).toISOString();

    for (const player of room.players) {
      if (!player.userId || !orderSet.has(player.playerId)) {
        continue;
      }
      void internal
        .archiveFinishedSession(player.userId, {
          clientSessionId,
          gameSlug: LE99_GAME_SLUG,
          mode: 'jouable_multi',
          difficulty: room.difficulty,
          status: 'terminee',
          outcome,
          duration_s,
          playerCount,
          playedAt,
        })
        .catch((err) => {
          const message = err instanceof Error ? err.message : 'erreur archivage E02';
          log('warn', `Archivage session Le 99 ignoré (${room.roomCode}) : ${message}`);
        });
    }
  }

  function getActiveRoomOrError(roomCode: string): RoomManagerResult<RoomRecord> {
    const normalized = roomCode.trim().toUpperCase();
    const room = rooms.get(normalized);
    if (!room) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.ROOM_NOT_FOUND,
        message: "Ce salon n'est plus actif.",
      };
    }
    const currentMs = now();
    const expiredReason = isRoomExpired(room, currentMs);
    if (expiredReason) {
      const payload: Le99RoomExpiredPayload = {
        roomCode: room.roomCode,
        reason: expiredReason,
        message: "Ce salon n'est plus actif.",
      };
      deleteRoom(room.roomCode);
      options.onRoomExpired?.(payload);
      return {
        ok: false,
        code: LE99_ERROR_CODES.ROOM_EXPIRED,
        message: "Ce salon n'est plus actif.",
      };
    }
    return { ok: true, data: room };
  }

  function detachSocketFromPreviousRoom(socketId: string): LeaveRoomResult | null {
    const binding = socketIndex.get(socketId);
    if (!binding) {
      return null;
    }
    const res = leaveRoom({ roomCode: binding.roomCode, playerId: binding.playerId });
    return res.ok ? res.data : null;
  }

  function createRoom(input: {
    readonly pseudo: string;
    readonly difficulty: Le99Difficulty;
    readonly socketId: string;
    readonly connectedProfile?: ConnectedProfileSummary | null;
  }): RoomManagerResult<CreateRoomResult> {
    sweepExpiredRooms();
    if (rooms.size >= maxRooms) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.ROOM_CAPACITY_REACHED,
        message: 'La taverne est pleine pour le moment. Réessaie plus tard.',
      };
    }

    const currentMs = now();
    const roomCode = generateRoomCode(rooms);
    const playerId = crypto.randomUUID();
    const reconnectToken = crypto.randomBytes(24).toString('base64url');
    const profile = input.connectedProfile ?? null;

    const host: RoomPlayerRecord = {
      playerId,
      pseudo: input.pseudo,
      avatarId: profile?.avatarId ?? DEFAULT_AVATAR_ID,
      joinedAtMs: currentMs,
      isAuthenticated: profile !== null,
      userId: profile?.userId ?? null,
      reconnectToken,
      socketId: input.socketId,
      isConnected: true,
      disconnectedAtMs: null,
      graceExpiresAtMs: null,
      turnStartedAtMs: null,
      hostTransferAtMs: null,
    };

    const room: RoomRecord = {
      roomCode,
      createdAtMs: currentMs,
      lastActivityAtMs: currentMs,
      phase: 'waiting',
      difficulty: input.difficulty,
      players: [host],
      hostPlayerId: host.playerId,
      engine: null,
      roundNumber: 0,
      startedAtMs: null,
      finishedAtMs: null,
      expiryWarningSentReason: null,
      processedActionIds: new Set<string>(),
    };

    const prevBinding = socketIndex.get(input.socketId) ?? null;
    let previousLeave: LeaveRoomResult | null = null;
    if (prevBinding) {
      const left = leaveRoom({ roomCode: prevBinding.roomCode, playerId: prevBinding.playerId });
      if (left.ok) {
        previousLeave = left.data;
      }
    }

    rooms.set(roomCode, room);
    socketIndex.set(input.socketId, { roomCode, playerId: host.playerId });

    return {
      ok: true,
      data: {
        room,
        player: host,
        publicState: projectPublicRoomState(room, inactivityTimeoutMs, maxLifetimeMs),
        previousLeave,
      },
    };
  }

  function joinRoom(input: {
    readonly roomCode: string;
    readonly pseudo: string;
    readonly socketId: string;
    readonly connectedProfile?: ConnectedProfileSummary | null;
  }): RoomManagerResult<JoinRoomResult> {
    const roomRes = getActiveRoomOrError(input.roomCode);
    if (!roomRes.ok) {
      return roomRes;
    }
    const room = roomRes.data;

    if (room.phase === 'playing' || room.phase === 'finished') {
      return {
        ok: false,
        code: LE99_ERROR_CODES.ROOM_ALREADY_STARTED,
        message: 'Partie déjà lancée.',
      };
    }

    const prevBinding = socketIndex.get(input.socketId) ?? null;
    const isSameRoom = prevBinding !== null && prevBinding.roomCode === room.roomCode;
    const existingPlayers = isSameRoom
      ? room.players.filter((p) => p.playerId !== prevBinding.playerId)
      : room.players;

    if (existingPlayers.length >= maxPlayers) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.ROOM_FULL,
        message: 'Ce salon est complet (10 joueurs max).',
      };
    }

    const currentMs = now();
    const dedupedPseudo = deduplicatePseudo(input.pseudo, existingPlayers);
    const playerId = crypto.randomUUID();
    const reconnectToken = crypto.randomBytes(24).toString('base64url');
    const profile = input.connectedProfile ?? null;

    const player: RoomPlayerRecord = {
      playerId,
      pseudo: dedupedPseudo,
      avatarId: profile?.avatarId ?? DEFAULT_AVATAR_ID,
      joinedAtMs: currentMs,
      isAuthenticated: profile !== null,
      userId: profile?.userId ?? null,
      reconnectToken,
      socketId: input.socketId,
      isConnected: true,
      disconnectedAtMs: null,
      graceExpiresAtMs: null,
      turnStartedAtMs: null,
      hostTransferAtMs: null,
    };

    let previousLeave: LeaveRoomResult | null = null;
    if (isSameRoom && prevBinding) {
      // Remplacement en place dans le même salon pour ne jamais supprimer un salon occupé par ce seul socket.
      const prevIndex = room.players.findIndex((p) => p.playerId === prevBinding.playerId);
      let wasHost = false;
      if (prevIndex !== -1) {
        const [removed] = room.players.splice(prevIndex, 1);
        wasHost = removed !== undefined && room.hostPlayerId === removed.playerId;
      }
      room.players.push(player);
      if (wasHost || !room.hostPlayerId) {
        room.hostPlayerId = player.playerId;
      }
    } else {
      if (prevBinding) {
        const left = leaveRoom({ roomCode: prevBinding.roomCode, playerId: prevBinding.playerId });
        if (left.ok) {
          previousLeave = left.data;
        }
      }
      room.players.push(player);
      if (!room.hostPlayerId) {
        room.hostPlayerId = player.playerId;
      }
    }

    touchActivity(room, currentMs);
    socketIndex.set(input.socketId, { roomCode: room.roomCode, playerId: player.playerId });

    return {
      ok: true,
      data: {
        room,
        player,
        publicState: projectPublicRoomState(room, inactivityTimeoutMs, maxLifetimeMs),
        previousLeave,
      },
    };
  }

  function setDifficulty(input: {
    readonly roomCode: string;
    readonly playerId: string;
    readonly difficulty: Le99Difficulty;
  }): RoomManagerResult<Le99PublicRoomState> {
    const roomRes = getActiveRoomOrError(input.roomCode);
    if (!roomRes.ok) {
      return roomRes;
    }
    const room = roomRes.data;
    if (room.hostPlayerId !== input.playerId) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.NOT_HOST,
        message: "Seul l'hôte peut changer la difficulté.",
      };
    }
    if (room.phase === 'playing') {
      return {
        ok: false,
        code: LE99_ERROR_CODES.ROOM_ALREADY_STARTED,
        message: 'Impossible de changer la difficulté en cours de manche.',
      };
    }
    room.difficulty = input.difficulty;
    touchActivity(room, now());
    return {
      ok: true,
      data: projectPublicRoomState(room, inactivityTimeoutMs, maxLifetimeMs),
    };
  }

  function startOrRestartGame(input: {
    readonly roomCode: string;
    readonly playerId: string;
    readonly isRestart: boolean;
  }): RoomManagerResult<{
    readonly publicState: Le99PublicRoomState;
    readonly handsBySocket: ReadonlyArray<{ readonly socketId: string; readonly payload: Le99HandPayload }>;
  }> {
    const roomRes = getActiveRoomOrError(input.roomCode);
    if (!roomRes.ok) {
      return roomRes;
    }
    const room = roomRes.data;

    if (room.hostPlayerId !== input.playerId) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.NOT_HOST,
        message: "Seul l'hôte peut lancer la manche.",
      };
    }

    if (input.isRestart && room.phase !== 'finished') {
      return {
        ok: false,
        code: LE99_ERROR_CODES.GAME_NOT_PLAYING,
        message: "La manche n'est pas terminée.",
      };
    }
    if (!input.isRestart && room.phase !== 'waiting') {
      return {
        ok: false,
        code: LE99_ERROR_CODES.ROOM_ALREADY_STARTED,
        message: 'Partie déjà lancée.',
      };
    }

    const activePlayers = room.players.filter((p) => p.isConnected);
    if (activePlayers.length < minPlayers) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.NOT_ENOUGH_PLAYERS,
        message: `Il faut au moins ${minPlayers} joueurs pour démarrer.`,
      };
    }

    const playerIds = activePlayers.map((p) => p.playerId);
    const engineRes = createInitialRoundState(playerIds, room.difficulty, rng);
    if (!engineRes.ok) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.NOT_ENOUGH_PLAYERS,
        message: engineRes.message,
      };
    }

    const currentMs = now();
    room.engine = engineRes.value;
    room.phase = 'playing';
    room.roundNumber += 1;
    room.startedAtMs = currentMs;
    room.finishedAtMs = null;
    room.processedActionIds.clear();
    touchActivity(room, currentMs);
    markActiveTurnStarted(room, currentMs);

    return {
      ok: true,
      data: {
        publicState: projectPublicRoomState(room, inactivityTimeoutMs, maxLifetimeMs),
        handsBySocket: projectPrivateHands(room, playerIds),
      },
    };
  }

  function playCard(input: {
    readonly roomCode: string;
    readonly playerId: string;
    readonly turnId: number;
    readonly actionId: string;
    readonly cardId: string;
    readonly jackChoice?: Le99JackChoice;
  }): RoomManagerResult<PlayCardResult> {
    const roomRes = getActiveRoomOrError(input.roomCode);
    if (!roomRes.ok) {
      return roomRes;
    }
    const room = roomRes.data;

    if (!room.engine || room.phase !== 'playing') {
      return {
        ok: false,
        code: LE99_ERROR_CODES.GAME_NOT_PLAYING,
        message: "La manche n'est pas en cours.",
      };
    }

    const playActionKey = makeActionKey('play', input.playerId, input.actionId);
    if (room.processedActionIds.has(playActionKey)) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.DUPLICATE_ACTION,
        message: 'Cette action a déjà été prise en compte.',
      };
    }

    if (input.turnId !== room.engine.turnId) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.STALE_TURN,
        message: 'Le tour a déjà avancé.',
      };
    }

    const player = room.players.find((p) => p.playerId === input.playerId);
    if (!player) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.UNAUTHORIZED,
        message: "Tu n'es pas dans ce salon.",
      };
    }

    const currentMs = now();
    const outcome = playEngineCard(
      room.engine,
      {
        playerId: player.playerId,
        playerPseudo: player.pseudo,
        cardId: input.cardId,
        ...(input.jackChoice !== undefined ? { jackChoice: input.jackChoice } : {}),
        playedAt: new Date(currentMs).toISOString(),
      },
      rng,
    );

    if (!outcome.ok) {
      return {
        ok: false,
        code: outcome.code,
        message: outcome.message,
      };
    }

    rememberActionKey(room, playActionKey);
    room.engine = outcome.value.state;
    touchActivity(room, currentMs);

    if (outcome.value.roundFinished) {
      room.phase = 'finished';
      room.finishedAtMs = currentMs;
      archiveFinishedRoundBestEffort(room, 'exact_99', currentMs);
    } else {
      markActiveTurnStarted(room, currentMs);
    }

    return {
      ok: true,
      data: {
        room,
        publicState: projectPublicRoomState(room, inactivityTimeoutMs, maxLifetimeMs),
        handsBySocket: projectPrivateHands(room, [player.playerId]),
        roundFinished: outcome.value.roundFinished,
      },
    };
  }

  function contestScore(input: {
    readonly roomCode: string;
    readonly playerId: string;
    readonly actionId: string;
  }): RoomManagerResult<ContestScoreResult> {
    const roomRes = getActiveRoomOrError(input.roomCode);
    if (!roomRes.ok) {
      return roomRes;
    }
    const room = roomRes.data;

    if (!room.engine || (room.phase !== 'playing' && room.phase !== 'finished')) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.GAME_NOT_PLAYING,
        message: "La manche n'a pas encore démarré.",
      };
    }

    if (!room.engine.lastMove) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.GAME_NOT_PLAYING,
        message: "Aucune carte n'a encore été posée.",
      };
    }

    const contestActionKey = makeActionKey('contest', input.playerId, input.actionId);
    if (room.processedActionIds.has(contestActionKey)) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.DUPLICATE_ACTION,
        message: 'Cette contestation a déjà été enregistrée.',
      };
    }

    const player = room.players.find((p) => p.playerId === input.playerId);
    if (!player) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.UNAUTHORIZED,
        message: "Tu n'es pas dans ce salon.",
      };
    }

    const currentMs = now();
    rememberActionKey(room, contestActionKey);
    touchActivity(room, currentMs);

    const penalty = computeContestPenalty(room.engine.currentTotal, room.difficulty);
    const payload: Le99ScoreContestedPayload = {
      roomCode: room.roomCode,
      contestedByPlayerId: player.playerId,
      contestedByPseudo: player.pseudo,
      difficulty: penalty.difficulty,
      actualTotal: penalty.actualTotal,
      penaltySips: penalty.penaltySips,
      penaltyLabel: penalty.penaltyLabel,
      timestamp: new Date(currentMs).toISOString(),
    };

    return {
      ok: true,
      data: {
        room,
        payload,
      },
    };
  }

  function leaveRoom(input: {
    readonly roomCode: string;
    readonly playerId: string;
  }): RoomManagerResult<LeaveRoomResult> {
    const normalized = input.roomCode.trim().toUpperCase();
    const room = rooms.get(normalized);
    if (!room) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.ROOM_NOT_FOUND,
        message: "Ce salon n'est plus actif.",
      };
    }

    const index = room.players.findIndex((p) => p.playerId === input.playerId);
    if (index === -1) {
      return {
        ok: false,
        code: LE99_ERROR_CODES.UNAUTHORIZED,
        message: "Tu n'es pas dans ce salon.",
      };
    }

    const [removed] = room.players.splice(index, 1);
    if (removed?.socketId) {
      const currentBinding = socketIndex.get(removed.socketId);
      if (currentBinding && currentBinding.playerId === removed.playerId) {
        socketIndex.delete(removed.socketId);
      }
    }

    if (room.players.length === 0) {
      rooms.delete(room.roomCode);
      return {
        ok: true,
        data: {
          roomCode: room.roomCode,
          roomDeleted: true,
          publicState: null,
          handsBySocket: [],
        },
      };
    }

    // Départ volontaire d'hôte : transfert immédiat au plus ancien joueur connecté (`4.1`).
    if (room.hostPlayerId === input.playerId) {
      transferHostToOldestConnected(room);
    }

    const currentMs = now();
    touchActivity(room, currentMs);

    if (room.engine && room.phase === 'playing') {
      room.engine = removePlayerFromRound(room.engine, input.playerId);
      if (room.engine.phase === 'finished') {
        room.phase = 'finished';
        room.finishedAtMs = currentMs;
        archiveFinishedRoundBestEffort(room, 'finish', currentMs);
      } else {
        markActiveTurnStarted(room, currentMs);
      }
    }

    return {
      ok: true,
      data: {
        roomCode: room.roomCode,
        roomDeleted: false,
        publicState: projectPublicRoomState(room, inactivityTimeoutMs, maxLifetimeMs),
        handsBySocket: projectPrivateHands(room),
      },
    };
  }

  function handleSocketDisconnect(socketId: string): DisconnectResult | null {
    const binding = socketIndex.get(socketId);
    if (!binding) {
      return null;
    }
    socketIndex.delete(socketId);

    const room = rooms.get(binding.roomCode);
    if (!room) {
      return null;
    }
    const player = room.players.find((p) => p.playerId === binding.playerId);
    if (!player) {
      return null;
    }

    // Préparation 4.2 : on conserve main et tour en marquant la déconnexion sans timer actif en 4.1.
    const currentMs = now();
    player.socketId = null;
    player.isConnected = false;
    player.disconnectedAtMs = currentMs;
    player.graceExpiresAtMs = currentMs + LE99_RECONNECT_GRACE_MS;
    if (room.hostPlayerId === player.playerId) {
      player.hostTransferAtMs = currentMs + 25 * 1000;
    }

    return {
      roomCode: room.roomCode,
      playerId: player.playerId,
      publicState: projectPublicRoomState(room, inactivityTimeoutMs, maxLifetimeMs),
    };
  }

  function sweepExpiredRooms(): void {
    const currentMs = now();
    for (const room of Array.from(rooms.values())) {
      const { expiresAtMs, reason } = computeExpiryMeta(room, inactivityTimeoutMs, maxLifetimeMs);
      const remainingMs = expiresAtMs - currentMs;
      if (remainingMs <= 0) {
        const expiredPayload: Le99RoomExpiredPayload = {
          roomCode: room.roomCode,
          reason,
          message: "Ce salon n'est plus actif.",
        };
        deleteRoom(room.roomCode);
        options.onRoomExpired?.(expiredPayload);
        continue;
      }

      if (remainingMs <= expiryWarningMs && room.expiryWarningSentReason !== reason) {
        room.expiryWarningSentReason = reason;
        options.onExpiryWarning?.({
          roomCode: room.roomCode,
          reason,
          remaining_s: Math.max(1, Math.ceil(remainingMs / 1000)),
          expiresAt: new Date(expiresAtMs).toISOString(),
        });
      }
    }
  }

  return {
    createRoom,
    joinRoom,
    setDifficulty,
    startGame: (input: { readonly roomCode: string; readonly playerId: string }) =>
      startOrRestartGame({ ...input, isRestart: false }),
    restartGame: (input: { readonly roomCode: string; readonly playerId: string }) =>
      startOrRestartGame({ ...input, isRestart: true }),
    playCard,
    contestScore,
    leaveRoom,
    detachSocketFromPreviousRoom,
    handleSocketDisconnect,
    sweepExpiredRooms,
    getRoom: (roomCode: string) => rooms.get(roomCode.trim().toUpperCase()) ?? null,
    getSocketBinding: (socketId: string) => socketIndex.get(socketId) ?? null,
    getRoomCount: () => rooms.size,
    getPublicState: (roomCode: string) => {
      const room = rooms.get(roomCode.trim().toUpperCase());
      return room ? projectPublicRoomState(room, inactivityTimeoutMs, maxLifetimeMs) : null;
    },
    transferHostToOldestConnected,
    markActiveTurnStarted,
    touchActivity,
  };
}

export type RoomManager = ReturnType<typeof createRoomManager>;
