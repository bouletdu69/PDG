import { z } from 'zod';
import {
  LE99_DIFFICULTIES,
  LE99_PROTOCOL_VERSION,
  LE99_PSEUDO_MAX,
  LE99_PSEUDO_MIN,
  LE99_ROOM_CODE_RE,
} from './le99-client.js';

export * from './le99-client.js';

export const le99ProtocolVersionSchema = z.literal(LE99_PROTOCOL_VERSION);

export const le99DifficultySchema = z.enum(LE99_DIFFICULTIES);

export const le99RoomCodeSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine((value) => LE99_ROOM_CODE_RE.test(value), {
    message: 'Code salon invalide (4 à 6 caractères autorisés sans I, O, 0 ni 1).',
  });

export const le99PseudoSchema = z
  .string()
  .transform((value) => value.replace(/\s+/g, ' ').trim())
  .refine((value) => value.length >= LE99_PSEUDO_MIN && value.length <= LE99_PSEUDO_MAX, {
    message: `Ton pseudo doit faire entre ${LE99_PSEUDO_MIN} et ${LE99_PSEUDO_MAX} caractères.`,
  });

export const le99ActionIdSchema = z
  .string()
  .trim()
  .min(1, 'actionId requis')
  .max(80, 'actionId trop long')
  .regex(/^[a-zA-Z0-9._:-]+$/, 'actionId invalide');

export const le99CardIdSchema = z
  .string()
  .trim()
  .min(2)
  .max(20)
  .regex(/^(?:A|2|3|4|5|6|7|8|9|10|J|Q|K)_(?:spades|hearts|diamonds|clubs)$/, 'Carte invalide');

export const le99JackChoiceSchema = z.enum(['plus10', 'minus10']);

export const le99CreateRoomPayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    pseudo: le99PseudoSchema,
    difficulty: le99DifficultySchema,
  })
  .strict();

export const le99JoinRoomPayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
    pseudo: le99PseudoSchema,
  })
  .strict();

export const le99LeaveRoomPayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
  })
  .strict();

export const le99StartGamePayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
  })
  .strict();

export const le99RestartGamePayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
  })
  .strict();

export const le99SetDifficultyPayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
    difficulty: le99DifficultySchema,
  })
  .strict();

export const le99PlayCardPayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
    turnId: z.number().int().min(1),
    actionId: le99ActionIdSchema,
    cardId: le99CardIdSchema,
    jackChoice: le99JackChoiceSchema.optional(),
  })
  .strict();

export const le99ContestScorePayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
    actionId: le99ActionIdSchema,
  })
  .strict();

export const le99ReconnectTokenSchema = z
  .string()
  .trim()
  .min(16, 'Jeton de reconnexion invalide')
  .max(128, 'Jeton de reconnexion trop long');

export const le99PlayerIdSchema = z
  .string()
  .trim()
  .min(1, 'Identifiant joueur requis')
  .max(80, 'Identifiant joueur invalide');

export const le99ReconnectPayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
    reconnectToken: le99ReconnectTokenSchema,
  })
  .strict();

export const le99HostSkipPayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
    targetPlayerId: le99PlayerIdSchema,
    turnId: z.number().int().min(1),
    actionId: le99ActionIdSchema,
  })
  .strict();

export const le99HostKickPayloadSchema = z
  .object({
    protocolVersion: le99ProtocolVersionSchema,
    roomCode: le99RoomCodeSchema,
    targetPlayerId: le99PlayerIdSchema,
    actionId: le99ActionIdSchema,
  })
  .strict();
