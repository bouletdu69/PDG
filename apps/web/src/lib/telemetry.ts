import type { GameMode, GameZone } from '@cdi/shared/catalog';
import { safeStorage, type KeyValueStorage } from './storage.js';

export const TELEMETRY_BUFFER_KEY = 'cdi_telemetry_buffer_v1';
export const TELEMETRY_BUFFER_MAX = 200;

export interface SessionStartEvent {
  readonly event: 'session_start';
  readonly timestamp: string;
}

export interface GameLaunchEvent {
  readonly event: 'game_launch';
  readonly timestamp: string;
  readonly gameSlug: string;
  readonly zone: GameZone;
  readonly mode: GameMode;
}

export type ClientTelemetryEvent = SessionStartEvent | GameLaunchEvent;

function isValidEvent(value: unknown): value is ClientTelemetryEvent {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (typeof candidate.timestamp !== 'string' || candidate.timestamp.length === 0) {
    return false;
  }
  if (candidate.event === 'session_start') {
    return true;
  }
  if (candidate.event === 'game_launch') {
    return (
      typeof candidate.gameSlug === 'string' &&
      (candidate.zone === 'table_de_jeu' || candidate.zone === 'scene_canape') &&
      (candidate.mode === 'regles' ||
        candidate.mode === 'jouable_local' ||
        candidate.mode === 'jouable_multi')
    );
  }
  return false;
}

export function readTelemetryBuffer(
  storage: KeyValueStorage = safeStorage,
): readonly ClientTelemetryEvent[] {
  const raw = storage.getItem(TELEMETRY_BUFFER_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidEvent);
  } catch {
    return [];
  }
}

function appendTelemetryEvent(
  event: ClientTelemetryEvent,
  storage: KeyValueStorage = safeStorage,
): readonly ClientTelemetryEvent[] {
  const current = readTelemetryBuffer(storage);
  const next = [...current, event];
  const trimmed =
    next.length > TELEMETRY_BUFFER_MAX ? next.slice(next.length - TELEMETRY_BUFFER_MAX) : next;
  storage.setItem(TELEMETRY_BUFFER_KEY, JSON.stringify(trimmed));
  return trimmed;
}

export function recordSessionStart(
  storage: KeyValueStorage = safeStorage,
  now: Date = new Date(),
): SessionStartEvent {
  const event: SessionStartEvent = {
    event: 'session_start',
    timestamp: now.toISOString(),
  };
  appendTelemetryEvent(event, storage);
  return event;
}

export function recordGameLaunch(
  payload: {
    readonly gameSlug: string;
    readonly zone: GameZone;
    readonly mode: GameMode;
  },
  storage: KeyValueStorage = safeStorage,
  now: Date = new Date(),
): GameLaunchEvent {
  const event: GameLaunchEvent = {
    event: 'game_launch',
    timestamp: now.toISOString(),
    gameSlug: payload.gameSlug,
    zone: payload.zone,
    mode: payload.mode,
  };
  appendTelemetryEvent(event, storage);
  return event;
}

export function clearTelemetryBuffer(storage: KeyValueStorage = safeStorage): void {
  storage.removeItem(TELEMETRY_BUFFER_KEY);
}
