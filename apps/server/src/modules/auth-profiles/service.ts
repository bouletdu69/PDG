import { favoriteGameSlugSchema, getAvatarById, type AvatarId } from '@cdi/shared/profile';
import {
  gameSessionInputSchema,
  type ArchivedGameSession,
  type GameSessionInput,
  type SessionRecordResponse,
} from '@cdi/shared/session';
import type { ProfileService } from './profileService.js';

/**
 * Projection minimale et sans e-mail/PII d'un profil connecté,
 * destinée aux autres modules serveur (`rooms` / `E04`).
 */
export interface ConnectedProfileSummary {
  readonly userId: string;
  readonly pseudo: string;
  readonly avatarId: AvatarId;
  readonly status: 'incomplet' | 'actif';
}

/**
 * Interface interne typée du module `auth-profiles` (`E02-REQ-10`).
 * Aucun autre module serveur ne doit importer `schema.ts` ni requêter
 * directement les tables SQL de `auth-profiles`.
 */
export interface AuthProfilesInternalService {
  getConnectedProfile(userId: string): Promise<ConnectedProfileSummary | null>;
  archiveFinishedSession(
    userId: string,
    input: GameSessionInput,
  ): Promise<SessionRecordResponse>;
  listFavorites(userId: string): Promise<readonly string[]>;
  setFavorite(userId: string, gameSlug: string, active: boolean): Promise<readonly string[]>;
  listFinishedSessions(userId: string, limit?: number): Promise<readonly ArchivedGameSession[]>;
}

export function createAuthProfilesInternalService(
  profileService: ProfileService,
): AuthProfilesInternalService {
  return {
    async getConnectedProfile(userId: string): Promise<ConnectedProfileSummary | null> {
      const profile = await profileService.getOrCreateProfile(userId);
      if (!profile) {
        return null;
      }
      return {
        userId: profile.userId,
        pseudo: profile.pseudo,
        avatarId: getAvatarById(profile.avatarId).id,
        status: profile.status,
      };
    },

    async archiveFinishedSession(
      userId: string,
      input: GameSessionInput,
    ): Promise<SessionRecordResponse> {
      const validated = gameSessionInputSchema.parse(input);
      if (validated.status !== 'terminee') {
        return { archived: false, reason: 'SESSION_IGNORED' };
      }
      return profileService.archiveFinishedSession(userId, validated);
    },

    async listFavorites(userId: string): Promise<readonly string[]> {
      return profileService.listFavorites(userId);
    },

    async setFavorite(
      userId: string,
      gameSlug: string,
      active: boolean,
    ): Promise<readonly string[]> {
      const validSlug = favoriteGameSlugSchema.parse(gameSlug);
      return active
        ? profileService.addFavorite(userId, validSlug)
        : profileService.removeFavorite(userId, validSlug);
    },

    async listFinishedSessions(
      userId: string,
      limit?: number,
    ): Promise<readonly ArchivedGameSession[]> {
      return profileService.listFinishedSessions(userId, limit);
    },
  };
}
