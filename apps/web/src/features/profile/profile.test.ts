import { describe, expect, it } from 'vitest';
import { createSafeStorage, type KeyValueStorage } from '../../lib/storage.js';
import {
  clearTelemetryBuffer,
  readTelemetryBuffer,
  recordAuthDrawerDismissed,
  recordAuthState,
} from '../../lib/telemetry.js';
import {
  AUTH_RETURN_TO_KEY,
  FAVORITES_CACHE_KEY,
  PROFILE_CACHE_KEY,
  SYNC_QUEUE_CACHE_KEY,
  consumePendingReturnTo,
  purgeAccountLocalCache,
  readCachedFavorites,
  readCachedProfile,
  savePendingReturnTo,
  writeCachedFavorites,
  writeCachedProfile,
} from './profileCache.js';

function createMemoryBackedStorage() {
  const map = new Map<string, string>();
  const backing: KeyValueStorage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  return createSafeStorage({ local: backing, session: null });
}

describe('profileCache (E02-REQ-04, E02-REQ-05, E02-REQ-06)', () => {
  it('stores profile without email, purges profile/favorites/queue cache on logout, and validates corrupted entries', () => {
    const storage = createMemoryBackedStorage();

    writeCachedProfile(
      {
        userId: 'u-1',
        pseudo: 'Sam',
        avatarId: 'renard-bar',
        status: 'actif',
        email: 'secret@example.com',
        updatedAt: '2026-12-22T00:00:00.000Z',
      },
      storage,
    );
    storage.setItem(FAVORITES_CACHE_KEY, JSON.stringify(['le-99']));
    storage.setItem(SYNC_QUEUE_CACHE_KEY, JSON.stringify([{ op: 'fav' }]));
    storage.setItem(AUTH_RETURN_TO_KEY, '/room/ABCD');

    const raw = storage.getItem(PROFILE_CACHE_KEY) ?? '';
    expect(raw).not.toContain('secret@example.com');
    expect(readCachedProfile(storage)).toEqual({
      userId: 'u-1',
      pseudo: 'Sam',
      avatarId: 'renard-bar',
      status: 'actif',
      updatedAt: '2026-12-22T00:00:00.000Z',
    });

    purgeAccountLocalCache(storage);
    expect(storage.getItem(PROFILE_CACHE_KEY)).toBeNull();
    expect(storage.getItem(FAVORITES_CACHE_KEY)).toBeNull();
    expect(storage.getItem(SYNC_QUEUE_CACHE_KEY)).toBeNull();
    expect(storage.getItem(AUTH_RETURN_TO_KEY)).toBeNull();

    storage.setItem(PROFILE_CACHE_KEY, '{"userId":"u-1","avatarId":"bad"}');
    expect(readCachedProfile(storage)).toBeNull();
    expect(storage.getItem(PROFILE_CACHE_KEY)).toBeNull();
  });

  it('saves and consumes sanitized returnTo paths once', () => {
    const storage = createMemoryBackedStorage();
    expect(savePendingReturnTo('/room/ABCD', storage)).toBe('/room/ABCD');
    expect(consumePendingReturnTo(storage)).toBe('/room/ABCD');
    expect(consumePendingReturnTo(storage)).toBeNull();

    expect(savePendingReturnTo('https://evil.test/phish', storage)).toBe('/');
    expect(consumePendingReturnTo(storage)).toBe('/');
  });

  it('caches deduplicated favorites and drops corrupted entries', () => {
    const storage = createMemoryBackedStorage();
    writeCachedFavorites(['le-99', 'kinito', 'le-99'], storage);
    expect(readCachedFavorites(storage)).toEqual(['le-99', 'kinito']);

    storage.setItem(FAVORITES_CACHE_KEY, '{not-json');
    expect(readCachedFavorites(storage)).toEqual([]);
    expect(storage.getItem(FAVORITES_CACHE_KEY)).toBeNull();

    writeCachedFavorites([], storage);
    expect(storage.getItem(FAVORITES_CACHE_KEY)).toBeNull();
  });
});

describe('OKR-4 auth telemetry events (E02-REQ-11)', () => {
  it('records auth_state and auth_drawer_dismissed without PII', () => {
    const storage = createMemoryBackedStorage();
    const t1 = new Date('2026-12-22T10:00:00.000Z');
    const t2 = new Date('2026-12-22T10:00:05.000Z');
    const t3 = new Date('2026-12-22T10:00:10.000Z');

    recordAuthState('guest', storage, t1);
    recordAuthDrawerDismissed('guest_continue', storage, t2);
    recordAuthState('connecte', storage, t3);

    expect(readTelemetryBuffer(storage)).toEqual([
      { event: 'auth_state', timestamp: t1.toISOString(), state: 'guest' },
      { event: 'auth_drawer_dismissed', timestamp: t2.toISOString(), context: 'guest_continue' },
      { event: 'auth_state', timestamp: t3.toISOString(), state: 'connecte' },
    ]);

    clearTelemetryBuffer(storage);
    expect(readTelemetryBuffer(storage)).toEqual([]);
  });
});
