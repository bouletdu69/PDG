import { z } from 'zod';
import { CATALOG_GAMES } from '../catalog/games.js';
import {
  GAME_RESULT_VALUES,
  GAME_SESSION_MODES,
  RECORDABLE_SESSION_STATUS_VALUES,
  SESSION_CLIENT_ID_MAX_LENGTH,
  SESSION_HISTORY_LIMIT,
  SESSION_MAX_DURATION_S,
  SESSION_MAX_PLAYER_COUNT,
  SESSION_OUTCOME_MAX_LENGTH,
  SESSION_STATUS_VALUES,
  isGameSessionMode,
  isRecordableSessionStatus,
  isValidClientSessionId,
  mapDbToMode,
  mapModeToDb,
  sumGameStats,
  type ArchivedGameSession,
  type DbSessionMode,
  type GameResult,
  type GameSessionInput,
  type GameStats,
  type ProfileStats,
  type GameSessionMode,
  type GameSessionStatus,
  type RecordableSessionStatus,
  type SessionHistoryResponse,
  type SessionRecordResponse,
} from './session-client.js';

export {
  GAME_RESULT_VALUES,
  GAME_SESSION_MODES,
  RECORDABLE_SESSION_STATUS_VALUES,
  SESSION_CLIENT_ID_MAX_LENGTH,
  SESSION_HISTORY_LIMIT,
  SESSION_MAX_DURATION_S,
  SESSION_MAX_PLAYER_COUNT,
  SESSION_OUTCOME_MAX_LENGTH,
  SESSION_STATUS_VALUES,
  isGameSessionMode,
  isRecordableSessionStatus,
  isValidClientSessionId,
  mapDbToMode,
  mapModeToDb,
  sumGameStats,
  type ArchivedGameSession,
  type DbSessionMode,
  type GameResult,
  type GameSessionInput,
  type GameStats,
  type ProfileStats,
  type GameSessionMode,
  type GameSessionStatus,
  type RecordableSessionStatus,
  type SessionHistoryResponse,
  type SessionRecordResponse,
};

const VALID_CATALOG_GAME_SLUGS = new Set(CATALOG_GAMES.map((game) => game.slug));

export const catalogGameSlugSchema = z
  .string()
  .trim()
  .min(1, 'Jeu requis.')
  .refine((slug) => VALID_CATALOG_GAME_SLUGS.has(slug), {
    message: 'Jeu inconnu du catalogue.',
  });

export const gameSessionStatusSchema = z.enum(SESSION_STATUS_VALUES);

export const recordableSessionStatusSchema = z.enum(RECORDABLE_SESSION_STATUS_VALUES);

export const gameSessionModeSchema = z.enum(GAME_SESSION_MODES);

export const sessionDifficultySchema = z.enum(['souka', 'india', 'nico', 'unique']);

export const clientSessionIdSchema = z
  .string()
  .trim()
  .min(1, 'Identifiant de session requis.')
  .max(SESSION_CLIENT_ID_MAX_LENGTH, 'Identifiant de session trop long.')
  .regex(/^[a-zA-Z0-9._:-]+$/, 'Identifiant de session invalide.');

export const gameSessionInputSchema = z
  .object({
    clientSessionId: clientSessionIdSchema,
    gameSlug: catalogGameSlugSchema,
    mode: gameSessionModeSchema,
    difficulty: sessionDifficultySchema,
    status: recordableSessionStatusSchema,
    outcome: z
      .string()
      .trim()
      .min(1, 'Résultat requis.')
      .max(SESSION_OUTCOME_MAX_LENGTH, 'Résultat trop long.'),
    duration_s: z.number().int().min(0).max(SESSION_MAX_DURATION_S).optional(),
    playerCount: z.number().int().min(1).max(SESSION_MAX_PLAYER_COUNT).optional(),
    result: z.enum(GAME_RESULT_VALUES).optional(),
    playedAt: z.iso.datetime({ offset: true }),
  })
  .strict()
  .refine(
    (data) => !(data.status === 'terminee' && data.outcome.toLowerCase() === 'abandonnee'),
    {
      path: ['outcome'],
      message: 'Résultat incohérent avec le statut de la partie.',
    },
  );

export const archivedGameSessionSchema = z
  .object({
    id: z.string().min(1),
    clientSessionId: z.string().min(1).nullable(),
    gameSlug: catalogGameSlugSchema,
    mode: gameSessionModeSchema,
    difficulty: sessionDifficultySchema,
    outcome: z.string().min(1).max(SESSION_OUTCOME_MAX_LENGTH),
    duration_s: z.number().int().min(0).max(SESSION_MAX_DURATION_S).nullable(),
    playerCount: z.number().int().min(1).max(SESSION_MAX_PLAYER_COUNT).nullable(),
    result: z.enum(GAME_RESULT_VALUES).nullish(),
    playedAt: z.iso.datetime({ offset: true }),
  })
  .strict();

export const sessionRecordResponseSchema = z.union([
  z
    .object({
      archived: z.literal(true),
      session: archivedGameSessionSchema,
    })
    .strict(),
  z
    .object({
      archived: z.literal(false),
      reason: z.literal('SESSION_IGNORED'),
    })
    .strict(),
]);

export const sessionHistoryResponseSchema = z
  .object({
    sessions: z.array(archivedGameSessionSchema).max(SESSION_HISTORY_LIMIT),
  })
  .strict();
