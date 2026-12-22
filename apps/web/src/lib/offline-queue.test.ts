import { describe, expect, it, vi } from 'vitest';
import type { GameSessionInput } from '@cdi/shared/session-client';
import { purgeAccountLocalCache } from '../features/profile/profileCache.js';
import { createSafeStorage, type KeyValueStorage } from './storage.js';
import {
  OFFLINE_QUEUE_KEY,
  OFFLINE_QUEUE_MAX,
  clearOfflineQueue,
  enqueueFavoriteMutation,
  enqueueFinishedSession,
  flushOfflineQueue,
  readOfflineQueue,
} from './offline-queue.js';

function createMemoryStorage() {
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

const finishedSession: GameSessionInput = {
  clientSessionId: 'local-kinito-01',
  gameSlug: 'kinito',
  mode: 'jouable_local',
  difficulty: 'india',
  status: 'terminee',
  outcome: 'terminee',
  duration_s: 180,
  playerCount: 4,
  playedAt: '2026-12-22T01:00:00.000Z',
};

describe('offline-queue (E02-REQ-09)', () => {
  it('deduplicates favorite toggles, ignores abandonnee sessions, and enforces FIFO cap', () => {
    const storage = createMemoryStorage();

    enqueueFavoriteMutation('le-99', 'add', storage);
    enqueueFavoriteMutation('le-99', 'remove', storage);
    expect(readOfflineQueue(storage)).toHaveLength(1);
    expect(readOfflineQueue(storage)[0]?.kind).toBe('favorite_remove');

    enqueueFinishedSession({ ...finishedSession, status: 'abandonnee' }, storage);
    expect(readOfflineQueue(storage)).toHaveLength(1);

    enqueueFinishedSession(finishedSession, storage);
    enqueueFinishedSession(finishedSession, storage);
    expect(readOfflineQueue(storage)).toHaveLength(2);

    clearOfflineQueue(storage);
    for (let i = 0; i < OFFLINE_QUEUE_MAX + 15; i += 1) {
      enqueueFinishedSession(
        {
          ...finishedSession,
          clientSessionId: `s-${i}`,
        },
        storage,
      );
    }
    const capped = readOfflineQueue(storage);
    expect(capped).toHaveLength(OFFLINE_QUEUE_MAX);
    expect(capped[0]?.kind === 'session_finish' ? capped[0].session.clientSessionId : '').toBe(
      's-15',
    );
  });

  it('replays queued favorite and finished session mutations in FIFO order when back online', async () => {
    const storage = createMemoryStorage();
    enqueueFavoriteMutation('le-99', 'add', storage);
    enqueueFinishedSession(finishedSession, storage);

    const onFavoriteSynced = vi.fn();
    const onSessionSynced = vi.fn();
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const href = String(url);
      if (href.includes('/favorites/')) {
        return new Response(JSON.stringify({ favorites: ['le-99'] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          archived: true,
          session: {
            id: '00000000-0000-4000-8000-000000000001',
            ...finishedSession,
          },
        }),
        {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    });

    const result = await flushOfflineQueue({
      storage,
      isOnline: true,
      fetchImpl: fetchMock as unknown as typeof fetch,
      onFavoriteSynced,
      onSessionSynced,
    });

    expect(result).toEqual({ status: 'ok', processed: 2, remaining: 0, droppedInvalid: 0 });
    expect(readOfflineQueue(storage)).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onFavoriteSynced).toHaveBeenCalledWith(['le-99']);
    expect(onSessionSynced).toHaveBeenCalledTimes(1);
  });

  it('keeps queue intact on 503 or 401, drops permanent 400 items, and purges on logout', async () => {
    const storage = createMemoryStorage();
    enqueueFavoriteMutation('le-99', 'add', storage);
    enqueueFinishedSession(finishedSession, storage);

    const dbDownResult = await flushOfflineQueue({
      storage,
      isOnline: true,
      fetchImpl: vi.fn(async () => new Response('', { status: 503 })) as unknown as typeof fetch,
    });
    expect(dbDownResult.status).toBe('db_unavailable');
    expect(readOfflineQueue(storage)).toHaveLength(2);

    const unauthResult = await flushOfflineQueue({
      storage,
      isOnline: true,
      fetchImpl: vi.fn(async () => new Response('', { status: 401 })) as unknown as typeof fetch,
    });
    expect(unauthResult.status).toBe('unauthenticated');
    expect(readOfflineQueue(storage)).toHaveLength(2);

    let call = 0;
    const dropBadResult = await flushOfflineQueue({
      storage,
      isOnline: true,
      fetchImpl: vi.fn(async () => {
        call += 1;
        if (call === 1) return new Response('', { status: 400 });
        return new Response(
          JSON.stringify({ archived: true, session: { id: 's1', ...finishedSession } }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }) as unknown as typeof fetch,
    });
    expect(dropBadResult).toEqual({
      status: 'ok',
      processed: 1,
      remaining: 0,
      droppedInvalid: 1,
    });

    enqueueFavoriteMutation('kinito', 'add', storage);
    expect(storage.getItem(OFFLINE_QUEUE_KEY)).not.toBeNull();
    purgeAccountLocalCache(storage);
    expect(storage.getItem(OFFLINE_QUEUE_KEY)).toBeNull();
  });
});
