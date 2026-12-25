import {
  isValidAvatarId,
  sanitizeReturnTo,
  type ProfileCacheData,
  type ProfileData,
} from '@cdi/shared/profile-client';
import { safeStorage, type KeyValueStorage } from '../../lib/storage.js';
import { setMyName } from '../players/playerNames.js';

export const PROFILE_CACHE_KEY = 'cdi_profile_cache_v1';
export const FAVORITES_CACHE_KEY = 'cdi_favorites_cache_v1';
export const SYNC_QUEUE_CACHE_KEY = 'cdi_sync_queue_v1';
export const AUTH_RETURN_TO_KEY = 'cdi_auth_return_to_v1';

export function readCachedProfile(
  storage: KeyValueStorage = safeStorage,
): ProfileCacheData | null {
  const raw = storage.getItem(PROFILE_CACHE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<ProfileCacheData>;
    if (
      typeof parsed.userId === 'string' &&
      parsed.userId.length > 0 &&
      typeof parsed.pseudo === 'string' &&
      parsed.pseudo.length >= 2 &&
      typeof parsed.avatarId === 'string' &&
      isValidAvatarId(parsed.avatarId) &&
      (parsed.status === 'incomplet' || parsed.status === 'actif') &&
      typeof parsed.updatedAt === 'string'
    ) {
      return {
        userId: parsed.userId,
        pseudo: parsed.pseudo,
        avatarId: parsed.avatarId,
        status: parsed.status,
        updatedAt: parsed.updatedAt,
      };
    }
    storage.removeItem(PROFILE_CACHE_KEY);
    return null;
  } catch {
    storage.removeItem(PROFILE_CACHE_KEY);
    return null;
  }
}

export function writeCachedProfile(
  profile: ProfileData | ProfileCacheData,
  storage: KeyValueStorage = safeStorage,
): void {
  const cachePayload: ProfileCacheData = {
    userId: profile.userId,
    pseudo: profile.pseudo,
    avatarId: profile.avatarId,
    status: profile.status,
    updatedAt: profile.updatedAt,
  };
  storage.setItem(PROFILE_CACHE_KEY, JSON.stringify(cachePayload));
}

export function readCachedFavorites(
  storage: KeyValueStorage = safeStorage,
): readonly string[] {
  const raw = storage.getItem(FAVORITES_CACHE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      storage.removeItem(FAVORITES_CACHE_KEY);
      return [];
    }
    const unique = Array.from(
      new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0)),
    );
    return unique;
  } catch {
    storage.removeItem(FAVORITES_CACHE_KEY);
    return [];
  }
}

export function writeCachedFavorites(
  favorites: readonly string[],
  storage: KeyValueStorage = safeStorage,
): void {
  const unique = Array.from(new Set(favorites.filter((item) => item.length > 0)));
  if (unique.length === 0) {
    storage.removeItem(FAVORITES_CACHE_KEY);
    return;
  }
  storage.setItem(FAVORITES_CACHE_KEY, JSON.stringify(unique));
}

/**
 * Purge le cache profil, favoris et file de synchro locale lors de la déconnexion
 * ou de la suppression de compte (téléphone partagé).
 */
export function purgeAccountLocalCache(storage: KeyValueStorage = safeStorage): void {
  storage.removeItem(PROFILE_CACHE_KEY);
  storage.removeItem(FAVORITES_CACHE_KEY);
  storage.removeItem(SYNC_QUEUE_CACHE_KEY);
  storage.removeItem(AUTH_RETURN_TO_KEY);
  // Le prochain compte connecté ne doit pas hériter du joueur du précédent.
  setMyName(null, storage);
}

export function savePendingReturnTo(
  rawPath: string,
  storage: KeyValueStorage = safeStorage,
): string {
  const safePath = sanitizeReturnTo(rawPath);
  storage.setItem(AUTH_RETURN_TO_KEY, safePath);
  return safePath;
}

export function consumePendingReturnTo(storage: KeyValueStorage = safeStorage): string | null {
  const raw = storage.getItem(AUTH_RETURN_TO_KEY);
  if (!raw) {
    return null;
  }
  storage.removeItem(AUTH_RETURN_TO_KEY);
  return sanitizeReturnTo(raw);
}
