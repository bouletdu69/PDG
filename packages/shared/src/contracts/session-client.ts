import type { DifficultyLevel } from '../catalog/types.js';

export const SESSION_HISTORY_LIMIT = 50;
export const SESSION_OUTCOME_MAX_LENGTH = 40;
export const SESSION_CLIENT_ID_MAX_LENGTH = 80;
export const SESSION_MAX_DURATION_S = 86_400;
export const SESSION_MAX_PLAYER_COUNT = 20;

export const SESSION_STATUS_VALUES = [
  'en_attente',
  'en_cours',
  'terminee',
  'abandonnee',
] as const;

export const RECORDABLE_SESSION_STATUS_VALUES = ['terminee', 'abandonnee'] as const;

export const GAME_SESSION_MODES = ['jouable_local', 'jouable_multi'] as const;

export type GameSessionStatus = (typeof SESSION_STATUS_VALUES)[number];
export type RecordableSessionStatus = (typeof RECORDABLE_SESSION_STATUS_VALUES)[number];
export type GameSessionMode = (typeof GAME_SESSION_MODES)[number];
export type DbSessionMode = 'local' | 'multi';

export interface GameSessionInput {
  readonly clientSessionId: string;
  readonly gameSlug: string;
  readonly mode: GameSessionMode;
  readonly difficulty: DifficultyLevel;
  readonly status: RecordableSessionStatus;
  readonly outcome: string;
  readonly duration_s?: number | undefined;
  readonly playerCount?: number | undefined;
  readonly playedAt: string;
}

export interface ArchivedGameSession {
  readonly id: string;
  readonly clientSessionId: string | null;
  readonly gameSlug: string;
  readonly mode: GameSessionMode;
  readonly difficulty: DifficultyLevel;
  readonly outcome: string;
  readonly duration_s: number | null;
  readonly playerCount: number | null;
  readonly playedAt: string;
}

export type SessionRecordResponse =
  | {
      readonly archived: true;
      readonly session: ArchivedGameSession;
    }
  | {
      readonly archived: false;
      readonly reason: 'SESSION_IGNORED';
    };

export interface SessionHistoryResponse {
  readonly sessions: readonly ArchivedGameSession[];
}

export function mapModeToDb(mode: GameSessionMode): DbSessionMode {
  return mode === 'jouable_multi' ? 'multi' : 'local';
}

export function mapDbToMode(mode: DbSessionMode): GameSessionMode {
  return mode === 'multi' ? 'jouable_multi' : 'jouable_local';
}

export function isRecordableSessionStatus(value: unknown): value is RecordableSessionStatus {
  return value === 'terminee' || value === 'abandonnee';
}

export function isGameSessionMode(value: unknown): value is GameSessionMode {
  return value === 'jouable_local' || value === 'jouable_multi';
}

export function isValidClientSessionId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= SESSION_CLIENT_ID_MAX_LENGTH &&
    /^[a-zA-Z0-9._:-]+$/.test(value)
  );
}
