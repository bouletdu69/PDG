import {
  isGameResult,
  isGameSessionMode,
  isValidClientSessionId,
  type ArchivedGameSession,
  type GameSessionInput,
} from '@cdi/shared/session-client';
import { SYNC_QUEUE_CACHE_KEY } from '../features/profile/profileCache.js';
import { safeStorage, type KeyValueStorage } from './storage.js';

export const OFFLINE_QUEUE_KEY = SYNC_QUEUE_CACHE_KEY;
export const OFFLINE_QUEUE_MAX = 100;

export type OfflineQueueItem =
  | {
      readonly id: string;
      readonly kind: 'favorite_add' | 'favorite_remove';
      readonly gameSlug: string;
      readonly createdAt: string;
    }
  | {
      readonly id: string;
      readonly kind: 'session_finish';
      readonly session: GameSessionInput;
      readonly createdAt: string;
    };

export interface FlushOfflineQueueResult {
  readonly status: 'ok' | 'busy' | 'offline' | 'db_unavailable' | 'unauthenticated';
  readonly processed: number;
  readonly remaining: number;
  readonly droppedInvalid: number;
}

export interface FlushOfflineQueueOptions {
  readonly storage?: KeyValueStorage;
  readonly isOnline?: boolean;
  readonly fetchImpl?: typeof fetch;
  readonly shouldContinue?: () => boolean;
  readonly onFavoriteSynced?: (favorites: readonly string[]) => void;
  readonly onSessionSynced?: (session: ArchivedGameSession) => void;
}

const VALID_DIFFICULTIES = new Set(['souka', 'india', 'nico', 'unique']);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATETIME_OFFSET_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const PERMANENT_INVALID_STATUSES = new Set([400, 404, 405, 410, 422]);

function isIsoDateTimeWithOffset(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    ISO_DATETIME_OFFSET_RE.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function isArchivedSessionPayload(value: unknown): value is ArchivedGameSession {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const s = value as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    s.id.length > 0 &&
    isValidSlug(s.gameSlug) &&
    isGameSessionMode(s.mode) &&
    typeof s.difficulty === 'string' &&
    VALID_DIFFICULTIES.has(s.difficulty) &&
    typeof s.outcome === 'string' &&
    isIsoDateTimeWithOffset(s.playedAt)
  );
}

function createItemId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `q-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isValidSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= 80 && SLUG_RE.test(value);
}

function isValidSessionPayload(value: unknown): value is GameSessionInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const s = value as Record<string, unknown>;
  return (
    isValidClientSessionId(s.clientSessionId) &&
    isValidSlug(s.gameSlug) &&
    isGameSessionMode(s.mode) &&
    typeof s.difficulty === 'string' &&
    VALID_DIFFICULTIES.has(s.difficulty) &&
    s.status === 'terminee' &&
    typeof s.outcome === 'string' &&
    s.outcome.trim().length >= 1 &&
    s.outcome.trim().length <= 40 &&
    s.outcome.trim().toLowerCase() !== 'abandonnee' &&
    isIsoDateTimeWithOffset(s.playedAt) &&
    (s.duration_s === undefined ||
      (typeof s.duration_s === 'number' &&
        Number.isInteger(s.duration_s) &&
        s.duration_s >= 0 &&
        s.duration_s <= 86_400)) &&
    (s.playerCount === undefined ||
      (typeof s.playerCount === 'number' &&
        Number.isInteger(s.playerCount) &&
        s.playerCount >= 1 &&
        s.playerCount <= 20)) &&
    (s.result === undefined || isGameResult(s.result))
  );
}

function isValidQueueItem(value: unknown): value is OfflineQueueItem {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const item = value as Record<string, unknown>;
  if (typeof item.id !== 'string' || item.id.length === 0) return false;
  if (typeof item.createdAt !== 'string' || !Number.isFinite(Date.parse(item.createdAt))) {
    return false;
  }
  if (item.kind === 'favorite_add' || item.kind === 'favorite_remove') {
    return isValidSlug(item.gameSlug);
  }
  if (item.kind === 'session_finish') {
    return isValidSessionPayload(item.session);
  }
  return false;
}

export function readOfflineQueue(
  storage: KeyValueStorage = safeStorage,
): readonly OfflineQueueItem[] {
  const raw = storage.getItem(OFFLINE_QUEUE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      storage.removeItem(OFFLINE_QUEUE_KEY);
      return [];
    }
    const valid = parsed.filter(isValidQueueItem);
    if (valid.length < parsed.length) {
      writeOfflineQueue(valid, storage);
    }
    return valid;
  } catch {
    storage.removeItem(OFFLINE_QUEUE_KEY);
    return [];
  }
}

function writeOfflineQueue(
  items: readonly OfflineQueueItem[],
  storage: KeyValueStorage = safeStorage,
): void {
  if (items.length === 0) {
    storage.removeItem(OFFLINE_QUEUE_KEY);
    return;
  }
  const trimmed =
    items.length > OFFLINE_QUEUE_MAX ? items.slice(items.length - OFFLINE_QUEUE_MAX) : items;
  storage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(trimmed));
}

/**
 * Ajoute ou remplace la dernière intention favori pour un jeu (FIFO bornée).
 */
export function enqueueFavoriteMutation(
  gameSlug: string,
  action: 'add' | 'remove',
  storage: KeyValueStorage = safeStorage,
  now: Date = new Date(),
): readonly OfflineQueueItem[] {
  if (!isValidSlug(gameSlug)) {
    return readOfflineQueue(storage);
  }
  const current = readOfflineQueue(storage).filter(
    (item) =>
      !(
        (item.kind === 'favorite_add' || item.kind === 'favorite_remove') &&
        item.gameSlug === gameSlug
      ),
  );
  const next: OfflineQueueItem[] = [
    ...current,
    {
      id: createItemId(),
      kind: action === 'add' ? 'favorite_add' : 'favorite_remove',
      gameSlug,
      createdAt: now.toISOString(),
    },
  ];
  writeOfflineQueue(next, storage);
  return readOfflineQueue(storage);
}

/**
 * Met en file une fin de partie `terminee` (ignore silencieusement `abandonnee`).
 * Déduplique par `clientSessionId`.
 */
export function enqueueFinishedSession(
  session: GameSessionInput,
  storage: KeyValueStorage = safeStorage,
  now: Date = new Date(),
): readonly OfflineQueueItem[] {
  const current = readOfflineQueue(storage);
  if (session.status !== 'terminee') {
    return current;
  }
  const deduped = current.filter(
    (item) =>
      !(
        item.kind === 'session_finish' &&
        item.session.clientSessionId === session.clientSessionId
      ),
  );
  const next: OfflineQueueItem[] = [
    ...deduped,
    {
      id: createItemId(),
      kind: 'session_finish',
      session,
      createdAt: now.toISOString(),
    },
  ];
  writeOfflineQueue(next, storage);
  return readOfflineQueue(storage);
}

export function clearOfflineQueue(storage: KeyValueStorage = safeStorage): void {
  storage.removeItem(OFFLINE_QUEUE_KEY);
}

function removeProcessedIds(
  processedIds: ReadonlySet<string>,
  storage: KeyValueStorage,
): readonly OfflineQueueItem[] {
  const remaining = readOfflineQueue(storage).filter((item) => !processedIds.has(item.id));
  writeOfflineQueue(remaining, storage);
  return remaining;
}

let flushInFlight = false;

export async function flushOfflineQueue(
  options: FlushOfflineQueueOptions = {},
): Promise<FlushOfflineQueueResult> {
  const storage = options.storage ?? safeStorage;
  const isOnline =
    options.isOnline !== undefined
      ? options.isOnline
      : typeof navigator === 'undefined' || navigator.onLine !== false;

  const initial = readOfflineQueue(storage);
  if (!isOnline) {
    return { status: 'offline', processed: 0, remaining: initial.length, droppedInvalid: 0 };
  }
  if (initial.length === 0) {
    return { status: 'ok', processed: 0, remaining: 0, droppedInvalid: 0 };
  }

  const isDefaultCall = options.storage === undefined && options.fetchImpl === undefined;
  if (isDefaultCall && flushInFlight) {
    return { status: 'busy', processed: 0, remaining: initial.length, droppedInvalid: 0 };
  }

  const fetchFn =
    options.fetchImpl !== undefined
      ? options.fetchImpl
      : typeof fetch === 'function'
        ? fetch
        : null;

  if (!fetchFn) {
    return { status: 'offline', processed: 0, remaining: initial.length, droppedInvalid: 0 };
  }

  if (isDefaultCall) {
    flushInFlight = true;
  }

  const shouldContinue = options.shouldContinue ?? (() => true);
  let processed = 0;
  let droppedInvalid = 0;
  let status: FlushOfflineQueueResult['status'] = 'ok';

  try {
    for (const item of initial) {
      if (!shouldContinue()) {
        break;
      }
      let response: Response;
      try {
        if (item.kind !== 'session_finish') {
          response = await fetchFn(
            `/api/profile/favorites/${encodeURIComponent(item.gameSlug)}`,
            {
              method: item.kind === 'favorite_add' ? 'PUT' : 'DELETE',
              credentials: 'include',
            },
          );
        } else {
          response = await fetchFn('/api/profile/sessions', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(item.session),
          });
        }
      } catch {
        status = 'offline';
        break;
      }

      if (!shouldContinue()) {
        break;
      }

      if (response.status === 503) {
        status = 'db_unavailable';
        break;
      }

      if (response.status === 401) {
        status = 'unauthenticated';
        break;
      }

      if (PERMANENT_INVALID_STATUSES.has(response.status)) {
        // Drop permanently invalid entry so it never blocks subsequent FIFO items.
        removeProcessedIds(new Set([item.id]), storage);
        droppedInvalid += 1;
        continue;
      }

      if (!response.ok) {
        status = 'offline';
        break;
      }

      // Remove before callbacks so readOfflineQueue() accurately reflects remaining pending items.
      removeProcessedIds(new Set([item.id]), storage);
      processed += 1;

      const payload = (await response.json().catch(() => null)) as
        | { favorites?: unknown; archived?: unknown; session?: unknown }
        | null;

      if (!shouldContinue()) {
        break;
      }

      if (
        (item.kind === 'favorite_add' || item.kind === 'favorite_remove') &&
        payload &&
        Array.isArray(payload.favorites)
      ) {
        const slugs = payload.favorites.filter((s): s is string => typeof s === 'string');
        options.onFavoriteSynced?.(slugs);
      } else if (
        item.kind === 'session_finish' &&
        payload &&
        payload.archived === true &&
        isArchivedSessionPayload(payload.session)
      ) {
        options.onSessionSynced?.(payload.session);
      }
    }
  } finally {
    if (isDefaultCall) {
      flushInFlight = false;
    }
  }

  return {
    status,
    processed,
    remaining: readOfflineQueue(storage).length,
    droppedInvalid,
  };
}
