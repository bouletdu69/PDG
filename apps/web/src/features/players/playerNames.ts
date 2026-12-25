import { useSyncExternalStore } from 'react';
import { getAnonymousPlayerLabel } from '@cdi/shared/games';
import { safeStorage, type KeyValueStorage } from '../../lib/storage.js';

/** Les prénoms restent sur ce téléphone : ni serveur, ni télémétrie, ni état de partie. */
export const PLAYER_NAMES_STORAGE_KEY = 'cdi_player_names_v1';
export const PLAYER_NAMES_LIMIT = 16;
export const PLAYER_NAME_MAX_LENGTH = 12;

export type PlayerLabeler = (index: number) => string;

const NO_NAMES: readonly string[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedNames: readonly string[] = NO_NAMES;

export function cleanPlayerName(value: string): string {
  return Array.from(value.replace(/\s+/g, ' ').trim()).slice(0, PLAYER_NAME_MAX_LENGTH).join('').trim();
}

export function parsePlayerNames(raw: string | null): readonly string[] {
  if (!raw) return NO_NAMES;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return NO_NAMES;
    return parsed
      .filter((entry): entry is string => typeof entry === 'string')
      .map(cleanPlayerName)
      .filter((entry) => entry.length > 0)
      .slice(0, PLAYER_NAMES_LIMIT);
  } catch {
    return NO_NAMES;
  }
}

export function getPlayerNames(storage: KeyValueStorage = safeStorage): readonly string[] {
  const raw = storage.getItem(PLAYER_NAMES_STORAGE_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedNames = parsePlayerNames(raw);
  }
  return cachedNames;
}

export function setPlayerNames(
  names: readonly string[],
  storage: KeyValueStorage = safeStorage,
): void {
  if (names.length === 0) storage.removeItem(PLAYER_NAMES_STORAGE_KEY);
  else storage.setItem(PLAYER_NAMES_STORAGE_KEY, JSON.stringify(names));
  listeners.forEach((listener) => listener());
}

export type AddPlayerResult =
  | { readonly ok: true; readonly names: readonly string[] }
  | { readonly ok: false; readonly message: string };

export function addPlayerName(names: readonly string[], value: string): AddPlayerResult {
  const name = cleanPlayerName(value);
  if (!name) return { ok: false, message: 'Écris un nom.' };
  if (names.length >= PLAYER_NAMES_LIMIT) {
    return { ok: false, message: `${PLAYER_NAMES_LIMIT} joueurs maximum.` };
  }
  const key = name.toLocaleLowerCase('fr');
  if (names.some((entry) => entry.toLocaleLowerCase('fr') === key)) {
    return { ok: false, message: `${name} est déjà dans la liste.` };
  }
  return { ok: true, names: [...names, name] };
}

export function getPlayerLabel(names: readonly string[], index: number): string {
  return names[index] ?? getAnonymousPlayerLabel(index);
}

/** Remplace « Joueur 2 » et « J2 » par le nom saisi, dans un message du moteur de jeu. */
export function personalizeMessage(message: string, names: readonly string[]): string {
  if (names.length === 0) return message;
  return message.replace(
    /\b(?:Joueur |J)(\d+)\b/g,
    (match, rank: string) => names[Number(rank) - 1] ?? match,
  );
}

/** Nombre de joueurs proposé au lancement : la liste saisie, sinon la valeur du jeu. */
export function getDefaultPlayerCount(fallback: number): number {
  const count = getPlayerNames().length;
  return count >= 2 ? count : fallback;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePlayerNames(): readonly string[] {
  return useSyncExternalStore(
    subscribe,
    () => getPlayerNames(),
    () => getPlayerNames(),
  );
}

export function usePlayerLabel(): PlayerLabeler {
  const names = usePlayerNames();
  return (index) => getPlayerLabel(names, index);
}
