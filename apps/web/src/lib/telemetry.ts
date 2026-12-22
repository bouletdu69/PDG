import type { DifficultyLevel, GameMode, GameZone } from '@cdi/shared/catalog';
import type {
  AuthDrawerDismissedEvent,
  AuthStateEvent,
  GameLaunchEvent,
  LocalGameFinishEvent,
  SessionStartEvent,
  TelemetryEvent,
} from '@cdi/shared/telemetry';
import { safeStorage, type KeyValueStorage } from './storage.js';

export type {
  AuthDrawerDismissedEvent,
  AuthStateEvent,
  GameLaunchEvent,
  LocalGameFinishEvent,
  SessionStartEvent,
  TelemetryEvent,
};

export const TELEMETRY_BUFFER_KEY = 'cdi_telemetry_buffer_v1';
export const TELEMETRY_BUFFER_MAX = 200;
export const TELEMETRY_ENDPOINT = '/api/telemetry';

export type ClientTelemetryEvent = TelemetryEvent;

const VALID_ZONES = new Set<string>(['table_de_jeu', 'scene_canape']);
const VALID_MODES = new Set<string>(['regles', 'jouable_local', 'jouable_multi']);
const VALID_DIFFICULTIES = new Set<string>(['souka', 'india', 'nico', 'unique']);
const VALID_AUTH_STATES = new Set<string>(['guest', 'connecte']);
const VALID_AUTH_CONTEXTS = new Set<string>(['profile_drawer', 'oauth_error', 'guest_continue']);

const GAME_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATETIME_WITH_OFFSET_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const ALLOWED_KEYS_BY_EVENT: Record<TelemetryEvent['event'], ReadonlySet<string>> = {
  session_start: new Set(['event', 'timestamp']),
  game_launch: new Set(['event', 'timestamp', 'gameSlug', 'zone', 'mode']),
  local_game_finish: new Set(['event', 'timestamp', 'gameSlug', 'difficulty', 'duration_s']),
  room_reconnect: new Set(['event', 'timestamp', 'gameSlug', 'success', 'reconnect_ms']),
  room_finish: new Set(['event', 'timestamp', 'gameSlug', 'playerCount', 'duration_s']),
  auth_state: new Set(['event', 'timestamp', 'state']),
  auth_drawer_dismissed: new Set(['event', 'timestamp', 'context']),
};

function hasOnlyAllowedKeys(
  candidate: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>,
): boolean {
  for (const key of Object.keys(candidate)) {
    if (!allowedKeys.has(key)) {
      return false;
    }
  }
  return true;
}

function isValidIsoTimestampWithOffset(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const match = ISO_DATETIME_WITH_OFFSET_RE.exec(value);
  if (!match || !match[1] || !match[2] || !match[3] || !match[4] || !match[5] || !match[6]) {
    return false;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const hour = Number.parseInt(match[4], 10);
  const minute = Number.parseInt(match[5], 10);
  const second = Number.parseInt(match[6], 10);
  if (hour > 23 || minute > 59 || second > 59) {
    return false;
  }
  const utcCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    utcCheck.getUTCFullYear() !== year ||
    utcCheck.getUTCMonth() !== month - 1 ||
    utcCheck.getUTCDate() !== day
  ) {
    return false;
  }
  return Number.isFinite(Date.parse(value));
}

function isValidGameSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= 80 &&
    GAME_SLUG_RE.test(value)
  );
}

function isOptionalIntInRange(value: unknown, min: number, max: number): boolean {
  return (
    value === undefined ||
    (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max)
  );
}

function isValidEvent(value: unknown): value is TelemetryEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  if (!isValidIsoTimestampWithOffset(candidate.timestamp)) {
    return false;
  }
  switch (candidate.event) {
    case 'session_start':
      return hasOnlyAllowedKeys(candidate, ALLOWED_KEYS_BY_EVENT.session_start);
    case 'game_launch':
      return (
        hasOnlyAllowedKeys(candidate, ALLOWED_KEYS_BY_EVENT.game_launch) &&
        isValidGameSlug(candidate.gameSlug) &&
        typeof candidate.zone === 'string' &&
        VALID_ZONES.has(candidate.zone) &&
        typeof candidate.mode === 'string' &&
        VALID_MODES.has(candidate.mode)
      );
    case 'local_game_finish':
      return (
        hasOnlyAllowedKeys(candidate, ALLOWED_KEYS_BY_EVENT.local_game_finish) &&
        isValidGameSlug(candidate.gameSlug) &&
        typeof candidate.difficulty === 'string' &&
        VALID_DIFFICULTIES.has(candidate.difficulty) &&
        isOptionalIntInRange(candidate.duration_s, 0, 86400)
      );
    case 'room_reconnect':
      return (
        hasOnlyAllowedKeys(candidate, ALLOWED_KEYS_BY_EVENT.room_reconnect) &&
        isValidGameSlug(candidate.gameSlug) &&
        typeof candidate.success === 'boolean' &&
        isOptionalIntInRange(candidate.reconnect_ms, 0, 120000)
      );
    case 'room_finish':
      return (
        hasOnlyAllowedKeys(candidate, ALLOWED_KEYS_BY_EVENT.room_finish) &&
        isValidGameSlug(candidate.gameSlug) &&
        isOptionalIntInRange(candidate.playerCount, 2, 10) &&
        isOptionalIntInRange(candidate.duration_s, 0, 86400)
      );
    case 'auth_state':
      return (
        hasOnlyAllowedKeys(candidate, ALLOWED_KEYS_BY_EVENT.auth_state) &&
        typeof candidate.state === 'string' &&
        VALID_AUTH_STATES.has(candidate.state)
      );
    case 'auth_drawer_dismissed':
      return (
        hasOnlyAllowedKeys(candidate, ALLOWED_KEYS_BY_EVENT.auth_drawer_dismissed) &&
        (candidate.context === undefined ||
          (typeof candidate.context === 'string' && VALID_AUTH_CONTEXTS.has(candidate.context)))
      );
    default:
      return false;
  }
}

export function readTelemetryBuffer(
  storage: KeyValueStorage = safeStorage,
): readonly TelemetryEvent[] {
  const raw = storage.getItem(TELEMETRY_BUFFER_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      storage.removeItem(TELEMETRY_BUFFER_KEY);
      return [];
    }
    const valid = parsed.filter(isValidEvent);
    if (valid.length < parsed.length) {
      writeTelemetryBuffer(valid, storage);
    }
    return valid;
  } catch {
    storage.removeItem(TELEMETRY_BUFFER_KEY);
    return [];
  }
}

function writeTelemetryBuffer(
  events: readonly TelemetryEvent[],
  storage: KeyValueStorage = safeStorage,
): void {
  if (events.length === 0) {
    storage.removeItem(TELEMETRY_BUFFER_KEY);
    return;
  }
  const trimmed =
    events.length > TELEMETRY_BUFFER_MAX
      ? events.slice(events.length - TELEMETRY_BUFFER_MAX)
      : events;
  storage.setItem(TELEMETRY_BUFFER_KEY, JSON.stringify(trimmed));
}

function appendTelemetryEvent(
  event: TelemetryEvent,
  storage: KeyValueStorage = safeStorage,
): readonly TelemetryEvent[] {
  const current = readTelemetryBuffer(storage);
  const next = [...current, event];
  writeTelemetryBuffer(next, storage);
  return next.length > TELEMETRY_BUFFER_MAX
    ? next.slice(next.length - TELEMETRY_BUFFER_MAX)
    : next;
}

function removeFlushedEvents(
  flushedSnapshot: readonly TelemetryEvent[],
  storage: KeyValueStorage,
): void {
  const current = readTelemetryBuffer(storage);
  const pendingCounts = new Map<string, number>();
  for (const event of flushedSnapshot) {
    const key = JSON.stringify(event);
    pendingCounts.set(key, (pendingCounts.get(key) ?? 0) + 1);
  }

  const remaining: TelemetryEvent[] = [];
  for (const event of current) {
    const key = JSON.stringify(event);
    const count = pendingCounts.get(key) ?? 0;
    if (count > 0) {
      pendingCounts.set(key, count - 1);
    } else {
      remaining.push(event);
    }
  }
  writeTelemetryBuffer(remaining, storage);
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

export function recordLocalGameFinish(
  payload: {
    readonly gameSlug: string;
    readonly difficulty: DifficultyLevel;
    readonly duration_s?: number;
  },
  storage: KeyValueStorage = safeStorage,
  now: Date = new Date(),
): LocalGameFinishEvent {
  const duration_s =
    payload.duration_s !== undefined && Number.isFinite(payload.duration_s)
      ? Math.max(0, Math.min(86400, Math.round(payload.duration_s)))
      : undefined;
  const event: LocalGameFinishEvent =
    duration_s !== undefined
      ? {
          event: 'local_game_finish',
          timestamp: now.toISOString(),
          gameSlug: payload.gameSlug,
          difficulty: payload.difficulty,
          duration_s,
        }
      : {
          event: 'local_game_finish',
          timestamp: now.toISOString(),
          gameSlug: payload.gameSlug,
          difficulty: payload.difficulty,
        };
  appendTelemetryEvent(event, storage);
  return event;
}

export function recordAuthState(
  state: AuthStateEvent['state'],
  storage: KeyValueStorage = safeStorage,
  now: Date = new Date(),
): AuthStateEvent {
  const event: AuthStateEvent = {
    event: 'auth_state',
    timestamp: now.toISOString(),
    state,
  };
  appendTelemetryEvent(event, storage);
  return event;
}

export function recordAuthDrawerDismissed(
  context?: AuthDrawerDismissedEvent['context'],
  storage: KeyValueStorage = safeStorage,
  now: Date = new Date(),
): AuthDrawerDismissedEvent {
  const event: AuthDrawerDismissedEvent =
    context !== undefined
      ? {
          event: 'auth_drawer_dismissed',
          timestamp: now.toISOString(),
          context,
        }
      : {
          event: 'auth_drawer_dismissed',
          timestamp: now.toISOString(),
        };
  appendTelemetryEvent(event, storage);
  return event;
}

export function clearTelemetryBuffer(storage: KeyValueStorage = safeStorage): void {
  storage.removeItem(TELEMETRY_BUFFER_KEY);
}

export interface FlushTelemetryOptions {
  readonly storage?: KeyValueStorage;
  readonly endpoint?: string;
  readonly isOnline?: boolean;
  readonly preferBeacon?: boolean;
  readonly sendBeacon?: ((url: string, data: BodyInit) => boolean) | null;
  readonly fetchImpl?: typeof fetch | null;
}

let flushInFlight = false;

export async function flushTelemetryBuffer(
  options: FlushTelemetryOptions = {},
): Promise<boolean> {
  const storage = options.storage ?? safeStorage;
  const endpoint = options.endpoint ?? TELEMETRY_ENDPOINT;
  const isOnline =
    options.isOnline !== undefined
      ? options.isOnline
      : typeof navigator === 'undefined' || navigator.onLine !== false;

  if (!isOnline) {
    return false;
  }

  const snapshot = readTelemetryBuffer(storage);
  if (snapshot.length === 0) {
    return true;
  }

  const isDefaultCall =
    options.storage === undefined &&
    options.sendBeacon === undefined &&
    options.fetchImpl === undefined;
  const payload = JSON.stringify({ events: snapshot });

  const beaconFn =
    options.sendBeacon !== undefined
      ? options.sendBeacon
      : typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function'
        ? navigator.sendBeacon.bind(navigator)
        : null;

  const trySendBeacon = (): boolean => {
    if (!beaconFn) {
      return false;
    }
    try {
      const blob = new Blob([payload], { type: 'application/json' });
      const queued = beaconFn(endpoint, blob);
      if (queued) {
        removeFlushedEvents(snapshot, storage);
        return true;
      }
    } catch {
      // Fallback to fetch keepalive or keep buffer intact.
    }
    return false;
  };

  if (options.preferBeacon && trySendBeacon()) {
    return true;
  }

  if (isDefaultCall && flushInFlight) {
    return false;
  }

  const fetchFn =
    options.fetchImpl !== undefined
      ? options.fetchImpl
      : typeof fetch === 'function'
        ? fetch
        : null;

  if (!fetchFn) {
    return options.preferBeacon ? false : trySendBeacon();
  }

  if (isDefaultCall) {
    flushInFlight = true;
  }
  try {
    const response = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: payload,
      keepalive: true,
    });
    if (!response.ok) {
      return false;
    }
    removeFlushedEvents(snapshot, storage);
    return true;
  } catch {
    return false;
  } finally {
    if (isDefaultCall) {
      flushInFlight = false;
    }
  }
}

export function installTelemetryAutoFlush(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const handleOnline = () => {
    void flushTelemetryBuffer();
  };
  const handlePageHide = () => {
    void flushTelemetryBuffer({ preferBeacon: true });
  };
  const handleVisibilityChange = () => {
    if (document.hidden) {
      void flushTelemetryBuffer({ preferBeacon: true });
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('pagehide', handlePageHide);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('pagehide', handlePageHide);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}
