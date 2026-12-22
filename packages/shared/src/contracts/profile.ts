import { z } from 'zod';
import { CATALOG_GAMES } from '../catalog/games.js';
import {
  DEFAULT_AVATAR_ID,
  DEFAULT_GUEST_PSEUDO,
  OAUTH_ERROR_MESSAGE,
  PROFILE_PSEUDO_MAX,
  PROFILE_PSEUDO_MIN,
  STATIC_AVATARS,
  getAvatarById,
  isValidAvatarId,
  normalizePseudo,
  sanitizeReturnTo,
  validatePseudoClient,
  type AvatarEntry,
  type AvatarId,
  type ProfileCacheData,
  type ProfileData,
} from '../profile/avatars.js';

export {
  DEFAULT_AVATAR_ID,
  DEFAULT_GUEST_PSEUDO,
  OAUTH_ERROR_MESSAGE,
  PROFILE_PSEUDO_MAX,
  PROFILE_PSEUDO_MIN,
  STATIC_AVATARS,
  getAvatarById,
  isValidAvatarId,
  normalizePseudo,
  sanitizeReturnTo,
  validatePseudoClient,
  type AvatarEntry,
  type AvatarId,
  type ProfileCacheData,
  type ProfileData,
};

export const profilePseudoSchema = z
  .string()
  .transform((value) => normalizePseudo(value))
  .refine((value) => value.length >= PROFILE_PSEUDO_MIN, {
    message: `Le pseudo doit contenir au moins ${PROFILE_PSEUDO_MIN} caractères.`,
  })
  .refine((value) => value.length <= PROFILE_PSEUDO_MAX, {
    message: `Le pseudo ne doit pas dépasser ${PROFILE_PSEUDO_MAX} caractères.`,
  });

export const avatarIdSchema = z
  .string()
  .trim()
  .refine((value) => isValidAvatarId(value), {
    message: 'Avatar inconnu.',
  });

export const updateProfileSchema = z
  .object({
    pseudo: profilePseudoSchema.optional(),
    avatarId: avatarIdSchema.optional(),
  })
  .strict()
  .refine((data) => data.pseudo !== undefined || data.avatarId !== undefined, {
    message: 'Aucune modification fournie.',
  });

export const profileStatusSchema = z.enum(['incomplet', 'actif']);

export const profileResponseSchema = z
  .object({
    userId: z.string().min(1),
    pseudo: z.string().min(PROFILE_PSEUDO_MIN).max(PROFILE_PSEUDO_MAX),
    avatarId: avatarIdSchema,
    status: profileStatusSchema,
    email: z.string().email().nullable(),
    updatedAt: z.iso.datetime({ offset: true }),
  })
  .strict();

export const returnToSchema = z
  .string()
  .optional()
  .transform((value) => sanitizeReturnTo(value));

const VALID_FAVORITE_SLUGS = new Set(CATALOG_GAMES.map((game) => game.slug));

export const favoriteGameSlugSchema = z
  .string()
  .trim()
  .min(1, 'Jeu requis.')
  .refine((slug) => VALID_FAVORITE_SLUGS.has(slug), {
    message: 'Jeu inconnu du catalogue.',
  });

export const favoritesResponseSchema = z
  .object({
    favorites: z.array(favoriteGameSlugSchema),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ProfileResponse = z.infer<typeof profileResponseSchema>;
export type FavoritesResponse = z.infer<typeof favoritesResponseSchema>;
