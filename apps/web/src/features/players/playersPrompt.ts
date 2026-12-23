import { safeStorage, type KeyValueStorage } from '../../lib/storage.js';

/** Heure de la dernière réponse : une appli mobile peut rester ouverte plusieurs jours. */
export const PLAYERS_ASKED_AT_KEY = 'cdi_players_asked_at_v1';
export const PLAYERS_PROMPT_INTERVAL_MS = 12 * 60 * 60_000;

/** Une fois par soirée : à l'ouverture de l'appli, sinon au premier jeu lancé. */
export function shouldAskPlayers(
  storage: KeyValueStorage | null = typeof window === 'undefined' ? null : safeStorage,
  now: number = Date.now(),
): boolean {
  if (!storage) return false;
  const askedAt = Number(storage.getItem(PLAYERS_ASKED_AT_KEY) ?? Number.NaN);
  // Une date absente, illisible ou dans le futur (horloge changée) relance la question.
  return !(askedAt <= now && now - askedAt < PLAYERS_PROMPT_INTERVAL_MS);
}

export function markPlayersAsked(
  storage: KeyValueStorage = safeStorage,
  now: number = Date.now(),
): void {
  storage.setItem(PLAYERS_ASKED_AT_KEY, String(now));
}
