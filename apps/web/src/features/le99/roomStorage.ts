import { safeStorage, type KeyValueStorage } from '../../lib/storage.js';

export const ROOM_TOKEN_PREFIX = 'room_token:';
export const LAST_GUEST_PSEUDO_KEY = 'le99_last_pseudo_v1';

export interface StoredRoomToken {
  readonly token: string;
  readonly playerId: string;
  readonly pseudo: string;
  readonly savedAt: number;
}

export function getRoomTokenStorageKey(roomCode: string): string {
  return `${ROOM_TOKEN_PREFIX}${roomCode.trim().toUpperCase()}`;
}

export function saveRoomToken(
  roomCode: string,
  entry: Omit<StoredRoomToken, 'savedAt'>,
  storage: KeyValueStorage = safeStorage,
  nowMs = Date.now(),
): void {
  const key = getRoomTokenStorageKey(roomCode);
  const payload: StoredRoomToken = {
    token: entry.token,
    playerId: entry.playerId,
    pseudo: entry.pseudo,
    savedAt: nowMs,
  };
  storage.setItem(key, JSON.stringify(payload));
}

export function readRoomToken(
  roomCode: string,
  storage: KeyValueStorage = safeStorage,
  maxAgeMs = 2 * 60 * 60 * 1000,
  nowMs = Date.now(),
): StoredRoomToken | null {
  const key = getRoomTokenStorageKey(roomCode);
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredRoomToken>;
    if (
      typeof parsed.token !== 'string' ||
      typeof parsed.playerId !== 'string' ||
      typeof parsed.pseudo !== 'string' ||
      typeof parsed.savedAt !== 'number'
    ) {
      storage.removeItem(key);
      return null;
    }
    if (nowMs - parsed.savedAt > maxAgeMs) {
      storage.removeItem(key);
      return null;
    }
    return {
      token: parsed.token,
      playerId: parsed.playerId,
      pseudo: parsed.pseudo,
      savedAt: parsed.savedAt,
    };
  } catch {
    storage.removeItem(key);
    return null;
  }
}

export function clearRoomToken(
  roomCode: string,
  storage: KeyValueStorage = safeStorage,
): void {
  storage.removeItem(getRoomTokenStorageKey(roomCode));
}

export function saveLastGuestPseudo(
  pseudo: string,
  storage: KeyValueStorage = safeStorage,
): void {
  const trimmed = pseudo.trim();
  if (trimmed.length >= 2) {
    storage.setItem(LAST_GUEST_PSEUDO_KEY, trimmed.slice(0, 16));
  }
}

export function readLastGuestPseudo(storage: KeyValueStorage = safeStorage): string {
  return storage.getItem(LAST_GUEST_PSEUDO_KEY)?.trim() ?? '';
}
