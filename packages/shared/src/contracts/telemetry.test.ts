import { describe, expect, it } from 'vitest';
import {
  TELEMETRY_BATCH_MAX,
  TELEMETRY_EVENT_NAMES,
  telemetryBatchSchema,
  telemetryEventSchema,
} from './telemetry.js';

const NOW = '2026-12-22T22:15:30.000Z';

describe('telemetry contract (E01-REQ-17 / E01-REQ-18 / INV-7)', () => {
  it('accepts all 7 valid anonymized OKR events', () => {
    const events = [
      { event: 'session_start', timestamp: NOW },
      {
        event: 'game_launch',
        timestamp: NOW,
        gameSlug: 'le-99',
        zone: 'table_de_jeu',
        mode: 'jouable_multi',
      },
      {
        event: 'local_game_finish',
        timestamp: NOW,
        gameSlug: 'precho',
        difficulty: 'nico',
        duration_s: 420,
      },
      {
        event: 'room_reconnect',
        timestamp: NOW,
        gameSlug: 'le-99',
        success: true,
        reconnect_ms: 2400,
      },
      {
        event: 'room_finish',
        timestamp: NOW,
        gameSlug: 'le-99',
        playerCount: 5,
        duration_s: 1200,
      },
      { event: 'auth_state', timestamp: NOW, state: 'guest' },
      { event: 'auth_drawer_dismissed', timestamp: NOW, context: 'guest_continue' },
    ];

    expect(events.map((e) => e.event)).toEqual([...TELEMETRY_EVENT_NAMES]);

    for (const event of events) {
      expect(telemetryEventSchema.safeParse(event).success).toBe(true);
    }

    const batch = telemetryBatchSchema.safeParse({ events });
    expect(batch.success).toBe(true);
  });

  it('rejects unknown PII keys on events and batch root (.strict())', () => {
    const piiPayloads = [
      { event: 'session_start', timestamp: NOW, ip: '203.0.113.10' },
      {
        event: 'game_launch',
        timestamp: NOW,
        gameSlug: 'kinito',
        zone: 'table_de_jeu',
        mode: 'jouable_local',
        pseudo: 'Lucas',
      },
      {
        event: 'game_launch',
        timestamp: NOW,
        gameSlug: 'kinito',
        zone: 'table_de_jeu',
        mode: 'jouable_local',
        email: 'lucas@example.com',
      },
      {
        event: 'room_reconnect',
        timestamp: NOW,
        gameSlug: 'le-99',
        success: true,
        roomCode: 'ABCD',
      },
      {
        event: 'room_finish',
        timestamp: NOW,
        gameSlug: 'le-99',
        cookie: 'sid=secret',
      },
    ];

    for (const payload of piiPayloads) {
      expect(telemetryEventSchema.safeParse(payload).success).toBe(false);
    }

    expect(
      telemetryBatchSchema.safeParse({
        events: [{ event: 'session_start', timestamp: NOW }],
        ip: '203.0.113.10',
      }).success,
    ).toBe(false);
  });

  it('rejects invalid timestamps, slugs, empty batches and oversized batches', () => {
    expect(
      telemetryEventSchema.safeParse({ event: 'session_start', timestamp: 'not-a-date' }).success,
    ).toBe(false);

    expect(
      telemetryEventSchema.safeParse({
        event: 'game_launch',
        timestamp: NOW,
        gameSlug: 'INVALID SLUG!',
        zone: 'table_de_jeu',
        mode: 'regles',
      }).success,
    ).toBe(false);

    expect(telemetryBatchSchema.safeParse({ events: [] }).success).toBe(false);

    const tooMany = Array.from({ length: TELEMETRY_BATCH_MAX + 1 }, () => ({
      event: 'session_start' as const,
      timestamp: NOW,
    }));
    expect(telemetryBatchSchema.safeParse({ events: tooMany }).success).toBe(false);
  });
});
