import type {
  Le99Card,
  Le99Difficulty,
  Le99Direction,
  Le99JackChoice,
  Le99PublicLastMove,
} from '../games/le99/types.js';
import type { AvatarId } from '../profile/avatars.js';

export type {
  Le99Card,
  Le99CardRank,
  Le99CardSuit,
  Le99Difficulty,
  Le99Direction,
  Le99JackChoice,
  Le99MoveEffect,
  Le99PublicLastMove,
} from '../games/le99/types.js';

export const LE99_PROTOCOL_VERSION = 1;
export const LE99_GAME_SLUG = 'le-99';

export const LE99_MIN_PLAYERS = 2;
export const LE99_MAX_PLAYERS = 10;
export const LE99_MAX_ROOMS = 50;
export const LE99_HAND_SIZE = 4;

export const LE99_PSEUDO_MIN = 2;
export const LE99_PSEUDO_MAX = 16;

export const LE99_ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const LE99_ROOM_CODE_MIN = 4;
export const LE99_ROOM_CODE_MAX = 6;
export const LE99_ROOM_CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4,6}$/;

export const LE99_INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
export const LE99_MAX_LIFETIME_MS = 2 * 60 * 60 * 1000;
export const LE99_EXPIRY_WARNING_MS = 5 * 60 * 1000;
export const LE99_RECONNECT_GRACE_MS = 120 * 1000;
export const LE99_HOST_RESCUE_DELAY_MS = 25 * 1000;
export const LE99_HOST_TRANSFER_DELAY_MS = 25 * 1000;

export const LE99_DIFFICULTIES = ['souka', 'india', 'nico'] as const;

export const LE99_CLIENT_EVENTS = {
  CREATE_ROOM: 'room:create',
  JOIN_ROOM: 'room:join',
  RECONNECT: 'room:reconnect',
  LEAVE_ROOM: 'room:leave',
  START_GAME: 'room:start',
  RESTART_GAME: 'room:restart',
  SET_DIFFICULTY: 'room:set_difficulty',
  PLAY_CARD: 'le99:play_card',
  CONTEST_SCORE: 'le99:contest_score',
  HOST_SKIP: 'room:host_skip',
  HOST_KICK: 'room:host_kick',
} as const;

export const LE99_SERVER_EVENTS = {
  ROOM_STATE: 'room:state',
  HAND: 'le99:hand',
  SCORE_CONTESTED: 'le99:score_contested',
  EXPIRY_WARNING: 'room:expiry_warning',
  ROOM_EXPIRED: 'room:expired',
  ROOM_ERROR: 'room:error',
  PLAYER_RECONNECTED: 'room:player_reconnected',
  HOST_TRANSFERRED: 'room:host_transferred',
  SESSION_EVICTED: 'room:session_evicted',
} as const;

export const LE99_ERROR_CODES = {
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  INVALID_PAYLOAD: 'INVALID_PAYLOAD',
  INVALID_PSEUDO: 'INVALID_PSEUDO',
  INVALID_ROOM_CODE: 'INVALID_ROOM_CODE',
  INVALID_DIFFICULTY: 'INVALID_DIFFICULTY',
  ROOM_CAPACITY_REACHED: 'ROOM_CAPACITY_REACHED',
  ROOM_FULL: 'ROOM_FULL',
  ROOM_ALREADY_STARTED: 'ROOM_ALREADY_STARTED',
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  ROOM_EXPIRED: 'ROOM_EXPIRED',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  NOT_HOST: 'NOT_HOST',
  NOT_ENOUGH_PLAYERS: 'NOT_ENOUGH_PLAYERS',
  NOT_YOUR_TURN: 'NOT_YOUR_TURN',
  GAME_NOT_PLAYING: 'GAME_NOT_PLAYING',
  CARD_NOT_IN_HAND: 'CARD_NOT_IN_HAND',
  JACK_CHOICE_REQUIRED: 'JACK_CHOICE_REQUIRED',
  DUPLICATE_ACTION: 'DUPLICATE_ACTION',
  STALE_TURN: 'STALE_TURN',
  HOST_RESCUE_NOT_READY: 'HOST_RESCUE_NOT_READY',
  TRANSPORT_ERROR: 'TRANSPORT_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
} as const;

export type Le99ErrorCode = (typeof LE99_ERROR_CODES)[keyof typeof LE99_ERROR_CODES];

export interface Le99ErrorEnvelope {
  readonly error: {
    readonly code: Le99ErrorCode;
    readonly message: string;
  };
}

export type Le99RoomPhase = 'waiting' | 'playing' | 'finished' | 'expired';

export interface Le99PublicPlayer {
  readonly playerId: string;
  readonly pseudo: string;
  readonly avatarId: AvatarId;
  readonly isHost: boolean;
  readonly isConnected: boolean;
  readonly handCount: number;
  readonly isAuthenticated: boolean;
  readonly disconnectedAt: string | null;
  readonly graceExpiresAt: string | null;
  readonly hostRescueReady: boolean;
  readonly hostRescueAt: string | null;
}

/**
 * État public strictement filtré (`INV-4` / `OQ-3`) :
 * jamais de `currentTotal`, `hands`, `deck`, `userId`, `email` ni `reconnectToken`.
 */
export interface Le99PublicRoomState {
  readonly protocolVersion: number;
  readonly roomCode: string;
  readonly gameSlug: typeof LE99_GAME_SLUG;
  readonly phase: Le99RoomPhase;
  readonly difficulty: Le99Difficulty;
  readonly players: readonly Le99PublicPlayer[];
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly playerOrder: readonly string[];
  readonly currentTurnPlayerId: string | null;
  readonly turnId: number;
  readonly direction: Le99Direction;
  readonly deckCount: number;
  readonly discardCount: number;
  readonly topDiscard: Le99Card | null;
  readonly lastMove: Le99PublicLastMove | null;
  readonly winnerPlayerId: string | null;
  readonly hostPlayerId: string | null;
  readonly roundNumber: number;
  readonly startedAt: string | null;
  readonly finishedAt: string | null;
  readonly expiresAt: string;
}

export interface Le99HandPayload {
  readonly roomCode: string;
  readonly turnId: number;
  readonly cards: readonly Le99Card[];
}

export interface Le99ScoreContestedPayload {
  readonly roomCode: string;
  readonly contestedByPlayerId: string;
  readonly contestedByPseudo: string;
  readonly difficulty: Le99Difficulty;
  readonly actualTotal: number;
  readonly penaltySips: number;
  readonly penaltyLabel: string;
  readonly timestamp: string;
}

export interface Le99ExpiryWarningPayload {
  readonly roomCode: string;
  readonly reason: 'inactivity' | 'max_lifetime';
  readonly remaining_s: number;
  readonly expiresAt: string;
}

export interface Le99RoomExpiredPayload {
  readonly roomCode: string;
  readonly reason: 'inactivity' | 'max_lifetime' | 'not_enough_players';
  readonly message: string;
}

export interface Le99SessionData {
  readonly roomCode: string;
  readonly playerId: string;
  readonly reconnectToken: string;
  readonly pseudo: string;
  readonly state: Le99PublicRoomState;
}

export interface Le99ReconnectSessionData extends Le99SessionData {
  readonly hand: Le99HandPayload | null;
  readonly reconnect_ms: number;
}

export interface Le99PlayerReconnectedPayload {
  readonly roomCode: string;
  readonly playerId: string;
  readonly pseudo: string;
  readonly reconnect_ms: number;
  readonly timestamp: string;
}

export type Le99HostTransferReason = 'leave' | 'disconnect_timeout';

export interface Le99HostTransferredPayload {
  readonly roomCode: string;
  readonly previousHostPlayerId: string | null;
  readonly previousHostPseudo: string | null;
  readonly newHostPlayerId: string;
  readonly newHostPseudo: string;
  readonly reason: Le99HostTransferReason;
  readonly timestamp: string;
}

export type Le99SessionEvictedReason = 'multi_tab' | 'kicked' | 'grace_expired';

export interface Le99SessionEvictedPayload {
  readonly roomCode: string;
  readonly reason: Le99SessionEvictedReason;
  readonly message: string;
}

export type Le99Ack<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly code: Le99ErrorCode; readonly message: string } };

export interface Le99CreateRoomInput {
  readonly protocolVersion: number;
  readonly pseudo: string;
  readonly difficulty: Le99Difficulty;
}

export interface Le99JoinRoomInput {
  readonly protocolVersion: number;
  readonly roomCode: string;
  readonly pseudo: string;
}

export interface Le99LeaveRoomInput {
  readonly protocolVersion: number;
  readonly roomCode: string;
}

export interface Le99StartGameInput {
  readonly protocolVersion: number;
  readonly roomCode: string;
}

export interface Le99RestartGameInput {
  readonly protocolVersion: number;
  readonly roomCode: string;
}

export interface Le99SetDifficultyInput {
  readonly protocolVersion: number;
  readonly roomCode: string;
  readonly difficulty: Le99Difficulty;
}

export interface Le99PlayCardRequest {
  readonly protocolVersion: number;
  readonly roomCode: string;
  readonly turnId: number;
  readonly actionId: string;
  readonly cardId: string;
  readonly jackChoice?: Le99JackChoice;
}

export interface Le99ContestScoreRequest {
  readonly protocolVersion: number;
  readonly roomCode: string;
  readonly actionId: string;
}

export interface Le99ReconnectRequest {
  readonly protocolVersion: number;
  readonly roomCode: string;
  readonly reconnectToken: string;
}

export interface Le99HostSkipRequest {
  readonly protocolVersion: number;
  readonly roomCode: string;
  readonly targetPlayerId: string;
  readonly turnId: number;
  readonly actionId: string;
}

export interface Le99HostKickRequest {
  readonly protocolVersion: number;
  readonly roomCode: string;
  readonly targetPlayerId: string;
  readonly actionId: string;
}

export function normalizeLe99Pseudo(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function validateLe99Pseudo(
  raw: string,
):
  | { readonly ok: true; readonly pseudo: string }
  | { readonly ok: false; readonly code: 'INVALID_PSEUDO'; readonly message: string } {
  const pseudo = normalizeLe99Pseudo(raw);
  if (pseudo.length < LE99_PSEUDO_MIN || pseudo.length > LE99_PSEUDO_MAX) {
    return {
      ok: false,
      code: 'INVALID_PSEUDO',
      message: `Ton pseudo doit faire entre ${LE99_PSEUDO_MIN} et ${LE99_PSEUDO_MAX} caractères.`,
    };
  }
  return { ok: true, pseudo };
}

export function normalizeLe99RoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .split('')
    .filter((char) => LE99_ROOM_CODE_ALPHABET.includes(char))
    .join('')
    .slice(0, LE99_ROOM_CODE_MAX);
}

export function isValidLe99RoomCode(raw: string): boolean {
  const cleaned = raw.trim().toUpperCase();
  return LE99_ROOM_CODE_RE.test(cleaned);
}

export function isLe99Difficulty(value: unknown): value is Le99Difficulty {
  return value === 'souka' || value === 'india' || value === 'nico';
}
