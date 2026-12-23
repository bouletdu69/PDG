import type { KeyValueStorage } from '../../lib/storage.js';

/** Vit le temps de la session du navigateur : la question revient à la soirée suivante. */
export const PLAYERS_PROMPT_KEY = 'cdi_players_prompt_v1';

function getSessionStorage(): KeyValueStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Sans stockage de session, on ne demande rien plutôt que de demander à chaque partie. */
export function shouldAskPlayers(storage: KeyValueStorage | null = getSessionStorage()): boolean {
  try {
    return storage !== null && storage.getItem(PLAYERS_PROMPT_KEY) === null;
  } catch {
    return false;
  }
}

export function markPlayersAsked(storage: KeyValueStorage | null = getSessionStorage()): void {
  try {
    storage?.setItem(PLAYERS_PROMPT_KEY, 'done');
  } catch {
    // Stockage plein ou bloqué : la question reviendra à la prochaine partie.
  }
}
