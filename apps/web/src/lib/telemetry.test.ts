import { describe, expect, it } from 'vitest';
import { createSafeStorage, type KeyValueStorage } from './storage.js';
import {
  clearTelemetryBuffer,
  readTelemetryBuffer,
  recordGameLaunch,
  recordSessionStart,
  TELEMETRY_BUFFER_KEY,
  TELEMETRY_BUFFER_MAX,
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

describe('client telemetry buffer OKR-1 (E01-REQ-13)', () => {
  it('records session_start and game_launch with ISO UTC timestamps', () => {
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

  it('caps the buffer FIFO at TELEMETRY_BUFFER_MAX entries and recovers from corrupted JSON', () => {
    const storage = createMemoryBackedStorage();
    storage.setItem(TELEMETRY_BUFFER_KEY, '{not-json');
    expect(readTelemetryBuffer(storage)).toEqual([]);

    for (let i = 0; i < TELEMETRY_BUFFER_MAX + 5; i += 1) {
      recordSessionStart(storage, new Date(Date.UTC(2026, 11, 22, 0, 0, i)));
    }

    const buffer = readTelemetryBuffer(storage);
    expect(buffer).toHaveLength(TELEMETRY_BUFFER_MAX);
    expect(buffer[0]?.timestamp).toBe(new Date(Date.UTC(2026, 11, 22, 0, 0, 5)).toISOString());

    clearTelemetryBuffer(storage);
    expect(readTelemetryBuffer(storage)).toEqual([]);
  });
});
