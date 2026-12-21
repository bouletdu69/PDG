import { z } from 'zod';

export const TELEMETRY_BATCH_MAX = 200;
export const TELEMETRY_RETENTION_DAYS = 30;
export const TELEMETRY_BODY_LIMIT_BYTES = 64 * 1024;

export const TELEMETRY_EVENT_NAMES = [
  'session_start',
  'game_launch',
  'local_game_finish',
  'room_reconnect',
  'room_finish',
  'auth_state',
  'auth_drawer_dismissed',
] as const;

export type TelemetryEventName = (typeof TELEMETRY_EVENT_NAMES)[number];

const isoTimestampSchema = z.iso.datetime({ offset: true });
const gameSlugSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug de jeu invalide');

const gameZoneSchema = z.enum(['table_de_jeu', 'scene_canape']);
const gameModeSchema = z.enum(['regles', 'jouable_local', 'jouable_multi']);
const difficultyLevelSchema = z.enum(['souka', 'india', 'nico', 'unique']);
const authStateValueSchema = z.enum(['guest', 'connecte']);
const authDrawerContextSchema = z.enum(['profile_drawer', 'oauth_error', 'guest_continue']);

export const sessionStartEventSchema = z
  .object({
    event: z.literal('session_start'),
    timestamp: isoTimestampSchema,
  })
  .strict();

export const gameLaunchEventSchema = z
  .object({
    event: z.literal('game_launch'),
    timestamp: isoTimestampSchema,
    gameSlug: gameSlugSchema,
    zone: gameZoneSchema,
    mode: gameModeSchema,
  })
  .strict();

export const localGameFinishEventSchema = z
  .object({
    event: z.literal('local_game_finish'),
    timestamp: isoTimestampSchema,
    gameSlug: gameSlugSchema,
    difficulty: difficultyLevelSchema,
    duration_s: z.number().int().min(0).max(86400).optional(),
  })
  .strict();

export const roomReconnectEventSchema = z
  .object({
    event: z.literal('room_reconnect'),
    timestamp: isoTimestampSchema,
    gameSlug: gameSlugSchema,
    success: z.boolean(),
    reconnect_ms: z.number().int().min(0).max(120000).optional(),
  })
  .strict();

export const roomFinishEventSchema = z
  .object({
    event: z.literal('room_finish'),
    timestamp: isoTimestampSchema,
    gameSlug: gameSlugSchema,
    playerCount: z.number().int().min(2).max(10).optional(),
    duration_s: z.number().int().min(0).max(86400).optional(),
  })
  .strict();

export const authStateEventSchema = z
  .object({
    event: z.literal('auth_state'),
    timestamp: isoTimestampSchema,
    state: authStateValueSchema,
  })
  .strict();

export const authDrawerDismissedEventSchema = z
  .object({
    event: z.literal('auth_drawer_dismissed'),
    timestamp: isoTimestampSchema,
    context: authDrawerContextSchema.optional(),
  })
  .strict();

export const telemetryEventSchema = z.discriminatedUnion('event', [
  sessionStartEventSchema,
  gameLaunchEventSchema,
  localGameFinishEventSchema,
  roomReconnectEventSchema,
  roomFinishEventSchema,
  authStateEventSchema,
  authDrawerDismissedEventSchema,
]);

export const telemetryBatchSchema = z
  .object({
    events: z.array(telemetryEventSchema).min(1).max(TELEMETRY_BATCH_MAX),
  })
  .strict();

export type SessionStartEvent = z.infer<typeof sessionStartEventSchema>;
export type GameLaunchEvent = z.infer<typeof gameLaunchEventSchema>;
export type LocalGameFinishEvent = z.infer<typeof localGameFinishEventSchema>;
export type RoomReconnectEvent = z.infer<typeof roomReconnectEventSchema>;
export type RoomFinishEvent = z.infer<typeof roomFinishEventSchema>;
export type AuthStateEvent = z.infer<typeof authStateEventSchema>;
export type AuthDrawerDismissedEvent = z.infer<typeof authDrawerDismissedEventSchema>;
export type TelemetryEvent = z.infer<typeof telemetryEventSchema>;
export type TelemetryBatch = z.infer<typeof telemetryBatchSchema>;
