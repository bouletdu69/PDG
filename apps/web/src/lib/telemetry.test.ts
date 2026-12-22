import { describe, expect, it, vi } from 'vitest';
import { createSafeStorage, type KeyValueStorage } from './storage.js';
import {
  clearTelemetryBuffer,
  flushTelemetryBuffer,
  readTelemetryBuffer,
  recordGameLaunch,
  recordSessionStart,
  TELEMETRY_BUFFER_KEY,
  TELEMETRY_BUFFER_MAX,
  TELEMETRY_ENDPOINT,
} from './telemetry.js';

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

describe('client telemetry buffer OKR-1 / OKR-2 (E01-REQ-13 / E01-REQ-18)', () => {
  it('records session_start and game_launch with ISO UTC timestamps and zero PII', () => {
    const storage = createMemoryBackedStorage();
    const startAt = new Date('2026-12-22T00:10:00.000Z');
    const launchAt = new Date('2026-12-22T00:10:09.500Z');

    recordSessionStart(storage, startAt);
    recordGameLaunch(
      { gameSlug: 'precho', zone: 'table_de_jeu', mode: 'jouable_local' },
      storage,
      launchAt,
    );

    expect(readTelemetryBuffer(storage)).toEqual([
      { event: 'session_start', timestamp: '2026-12-22T00:10:00.000Z' },
      {
        event: 'game_launch',
        timestamp: '2026-12-22T00:10:09.500Z',
        gameSlug: 'precho',
        zone: 'table_de_jeu',
        mode: 'jouable_local',
      },
    ]);
  });

  it('degrades silently to in-memory storage when localStorage throws', () => {
    const throwingStorage: KeyValueStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    const storage = createSafeStorage({ local: throwingStorage, session: throwingStorage });

    recordSessionStart(storage, new Date('2026-12-22T00:00:00.000Z'));
    recordGameLaunch(
      { gameSlug: 'le-99', zone: 'table_de_jeu', mode: 'jouable_multi' },
      storage,
      new Date('2026-12-22T00:00:04.000Z'),
    );

    expect(storage.getActiveTier()).toBe('memory');
    expect(readTelemetryBuffer(storage)).toHaveLength(2);
  });

  it('caps the buffer FIFO at TELEMETRY_BUFFER_MAX entries and purges corrupted JSON', () => {
    const storage = createMemoryBackedStorage();
    storage.setItem(TELEMETRY_BUFFER_KEY, '{not-json');
    expect(readTelemetryBuffer(storage)).toEqual([]);
    expect(storage.getItem(TELEMETRY_BUFFER_KEY)).toBeNull();

    storage.setItem(TELEMETRY_BUFFER_KEY, JSON.stringify({ not: 'an-array' }));
    expect(readTelemetryBuffer(storage)).toEqual([]);
    expect(storage.getItem(TELEMETRY_BUFFER_KEY)).toBeNull();

    for (let i = 0; i < TELEMETRY_BUFFER_MAX + 5; i += 1) {
      recordSessionStart(storage, new Date(Date.UTC(2026, 11, 22, 0, 0, i)));
    }

    const buffer = readTelemetryBuffer(storage);
    expect(buffer).toHaveLength(TELEMETRY_BUFFER_MAX);
    expect(buffer[0]?.timestamp).toBe(new Date(Date.UTC(2026, 11, 22, 0, 0, 5)).toISOString());

    clearTelemetryBuffer(storage);
    expect(readTelemetryBuffer(storage)).toEqual([]);
  });

  it('keeps buffer intact while offline without calling sendBeacon or fetch', async () => {
    const storage = createMemoryBackedStorage();
    recordGameLaunch(
      { gameSlug: 'le-99', zone: 'table_de_jeu', mode: 'jouable_multi' },
      storage,
      new Date('2026-12-22T22:00:00.000Z'),
    );
    const sendBeacon = vi.fn(() => true);
    const fetchImpl = vi.fn();

    const flushed = await flushTelemetryBuffer({
      storage,
      isOnline: false,
      sendBeacon,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(flushed).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(readTelemetryBuffer(storage)).toHaveLength(1);
  });

  it('prefers fetch keepalive during active sessions and preserves buffer on HTTP 429/500 even if sendBeacon is available', async () => {
    const storage = createMemoryBackedStorage();
    recordGameLaunch(
      { gameSlug: 'kinito', zone: 'table_de_jeu', mode: 'jouable_local' },
      storage,
      new Date('2026-12-22T22:01:00.000Z'),
    );

    const sendBeacon = vi.fn(() => true);
    const rateLimitedFetch = vi.fn(async () => ({ ok: false, status: 429 }) as Response);

    const rateLimitedResult = await flushTelemetryBuffer({
      storage,
      isOnline: true,
      sendBeacon,
      fetchImpl: rateLimitedFetch as unknown as typeof fetch,
    });

    expect(rateLimitedResult).toBe(false);
    expect(sendBeacon).not.toHaveBeenCalled();
    expect(rateLimitedFetch).toHaveBeenCalledWith(
      TELEMETRY_ENDPOINT,
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    expect(readTelemetryBuffer(storage)).toHaveLength(1);
  });

  it('uses sendBeacon Blob application/json when preferBeacon is true (pagehide/hidden)', async () => {
    const storage = createMemoryBackedStorage();
    recordGameLaunch(
      { gameSlug: 'kinito', zone: 'table_de_jeu', mode: 'jouable_local' },
      storage,
      new Date('2026-12-22T22:01:00.000Z'),
    );

    let capturedUrl = '';
    let capturedBlob: Blob | null = null;
    const sendBeacon = vi.fn((url: string, data: BodyInit) => {
      capturedUrl = url;
      capturedBlob = data as Blob;
      return true;
    });
    const fetchImpl = vi.fn();

    const flushed = await flushTelemetryBuffer({
      storage,
      isOnline: true,
      preferBeacon: true,
      sendBeacon,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(flushed).toBe(true);
    expect(capturedUrl).toBe(TELEMETRY_ENDPOINT);
    expect(capturedBlob).toBeInstanceOf(Blob);
    expect(capturedBlob?.type).toBe('application/json');
    expect(JSON.parse(await capturedBlob!.text())).toEqual({
      events: [
        {
          event: 'game_launch',
          timestamp: '2026-12-22T22:01:00.000Z',
          gameSlug: 'kinito',
          zone: 'table_de_jeu',
          mode: 'jouable_local',
        },
      ],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(readTelemetryBuffer(storage)).toEqual([]);
  });

  it('falls back to fetch keepalive when preferBeacon sendBeacon fails and preserves buffer on HTTP failure', async () => {
    const storage = createMemoryBackedStorage();
    recordSessionStart(storage, new Date('2026-12-22T22:02:00.000Z'));

    const sendBeacon = vi.fn(() => false);
    const failingFetch = vi.fn(async () => ({ ok: false, status: 500 }) as Response);

    const failResult = await flushTelemetryBuffer({
      storage,
      isOnline: true,
      preferBeacon: true,
      sendBeacon,
      fetchImpl: failingFetch as unknown as typeof fetch,
    });

    expect(failResult).toBe(false);
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(failingFetch).toHaveBeenCalledWith(
      TELEMETRY_ENDPOINT,
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    expect(readTelemetryBuffer(storage)).toHaveLength(1);

    // Concurrent event appended during async fetch must survive flush cleanup.
    let resolveFetch!: (res: Response) => void;
    const pendingFetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );

    const flushPromise = flushTelemetryBuffer({
      storage,
      isOnline: true,
      sendBeacon: null,
      fetchImpl: pendingFetch as unknown as typeof fetch,
    });

    recordGameLaunch(
      { gameSlug: 'finito', zone: 'table_de_jeu', mode: 'jouable_local' },
      storage,
      new Date('2026-12-22T22:02:05.000Z'),
    );

    resolveFetch({ ok: true, status: 202 } as Response);
    expect(await flushPromise).toBe(true);
    expect(readTelemetryBuffer(storage)).toEqual([
      {
        event: 'game_launch',
        timestamp: '2026-12-22T22:02:05.000Z',
        gameSlug: 'finito',
        zone: 'table_de_jeu',
        mode: 'jouable_local',
      },
    ]);
  });

  it('filters out PII/unknown keys, invalid timestamps, bad slugs and out-of-range fields before sending', async () => {
    const storage = createMemoryBackedStorage();
    const validEvent = {
      event: 'local_game_finish',
      timestamp: '2026-12-22T22:10:00.000Z',
      gameSlug: 'precho',
      difficulty: 'india',
      duration_s: 300,
    };
    const poisonedEntries = [
      // Unknown PII keys
      { event: 'session_start', timestamp: '2026-12-22T22:10:00.000Z', ip: '203.0.113.5' },
      {
        event: 'game_launch',
        timestamp: '2026-12-22T22:10:00.000Z',
        gameSlug: 'le-99',
        zone: 'table_de_jeu',
        mode: 'jouable_multi',
        pseudo: 'Lucas',
      },
      { event: 'auth_state', timestamp: '2026-12-22T22:10:00.000Z', state: 'guest', email: 'a@b.c' },
      {
        event: 'room_reconnect',
        timestamp: '2026-12-22T22:10:00.000Z',
        gameSlug: 'le-99',
        success: true,
        roomCode: 'ABCD',
      },
      { event: 'session_start', timestamp: '2026-12-22T22:10:00.000Z', cookie: 'sid=1' },
      // Invalid timestamps
      { event: 'session_start', timestamp: '2026-12-22T22:10:00' }, // missing offset
      { event: 'session_start', timestamp: '2026-02-31T10:00:00.000Z' }, // invalid calendar date
      { event: 'session_start', timestamp: 'not-a-date' },
      // Invalid gameSlug
      {
        event: 'game_launch',
        timestamp: '2026-12-22T22:10:00.000Z',
        gameSlug: 'Bad_Slug!',
        zone: 'table_de_jeu',
        mode: 'regles',
      },
      {
        event: 'game_launch',
        timestamp: '2026-12-22T22:10:00.000Z',
        gameSlug: 'a'.repeat(81),
        zone: 'table_de_jeu',
        mode: 'regles',
      },
      // Out-of-bounds optional integers
      {
        event: 'local_game_finish',
        timestamp: '2026-12-22T22:10:00.000Z',
        gameSlug: 'precho',
        difficulty: 'india',
        duration_s: 86401,
      },
      {
        event: 'room_reconnect',
        timestamp: '2026-12-22T22:10:00.000Z',
        gameSlug: 'le-99',
        success: true,
        reconnect_ms: 120001,
      },
      {
        event: 'room_finish',
        timestamp: '2026-12-22T22:10:00.000Z',
        gameSlug: 'le-99',
        playerCount: 1,
      },
      {
        event: 'room_finish',
        timestamp: '2026-12-22T22:10:00.000Z',
        gameSlug: 'le-99',
        playerCount: 11,
      },
      validEvent,
    ];

    storage.setItem(TELEMETRY_BUFFER_KEY, JSON.stringify(poisonedEntries));

    let sentPayload: unknown = null;
    const sendBeacon = vi.fn((_url: string, data: BodyInit) => {
      sentPayload = data;
      return true;
    });

    expect(readTelemetryBuffer(storage)).toEqual([validEvent]);
    expect(JSON.parse(storage.getItem(TELEMETRY_BUFFER_KEY) ?? '[]')).toEqual([validEvent]);

    const flushed = await flushTelemetryBuffer({
      storage,
      isOnline: true,
      sendBeacon,
      fetchImpl: null,
    });
    expect(flushed).toBe(true);
    expect(JSON.parse(await (sentPayload as Blob).text())).toEqual({
      events: [validEvent],
    });
  });

  it('sends buffered events via sendBeacon on preferBeacon even while a default fetch is in flight', async () => {
    clearTelemetryBuffer();
    recordSessionStart(undefined, new Date('2026-12-22T22:10:00.000Z'));

    let resolveFetch!: (res: Response) => void;
    const inflightFetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        }),
    );
    let capturedBeaconBlob: Blob | null = null;
    const sendBeacon = vi.fn((_url: string, data: BodyInit) => {
      capturedBeaconBlob = data as Blob;
      return true;
    });

    vi.stubGlobal('fetch', inflightFetch);
    vi.stubGlobal('navigator', { onLine: true, sendBeacon });
    try {
      const firstFlushPromise = flushTelemetryBuffer();
      expect(inflightFetch).toHaveBeenCalledTimes(1);

      recordGameLaunch(
        { gameSlug: 'kinito', zone: 'table_de_jeu', mode: 'jouable_local' },
        undefined,
        new Date('2026-12-22T22:10:02.000Z'),
      );

      const beaconFlushed = await flushTelemetryBuffer({ preferBeacon: true });
      expect(beaconFlushed).toBe(true);
      expect(sendBeacon).toHaveBeenCalledTimes(1);
      expect(readTelemetryBuffer()).toEqual([]);

      resolveFetch({ ok: true, status: 202 } as Response);
      await firstFlushPromise;

      expect(capturedBeaconBlob).toBeInstanceOf(Blob);
      const parsed = JSON.parse(await capturedBeaconBlob!.text()) as {
        events?: Array<{ event: string }>;
      };
      expect(parsed.events?.map((e) => e.event)).toEqual(['session_start', 'game_launch']);
    } finally {
      vi.unstubAllGlobals();
      clearTelemetryBuffer();
    }
  });
});
