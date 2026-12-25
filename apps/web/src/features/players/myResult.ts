import type { GameResult } from '@cdi/shared/session-client';
import { getMyPlayerIndex } from './playerNames.js';

/** Seul le résultat du propriétaire du compte part au serveur, jamais celui des autres. */
export function getMyResult(
  winners: readonly number[] | undefined,
  playerCount: number,
  myIndex: number = getMyPlayerIndex(),
): GameResult | undefined {
  if (!winners || myIndex < 0 || myIndex >= playerCount) return undefined;
  return winners.includes(myIndex) ? 'won' : 'lost';
}
