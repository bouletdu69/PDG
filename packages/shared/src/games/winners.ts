import type { CardTabletopState } from './tabletop.js';

/** Même barème que les règles maison : un shot remplace 5 gorgées, un cul sec 10. */
const SHOT_SIPS = 5;
const CUL_SEC_SIPS = 10;

export interface RankedScore {
  readonly drunk: number;
  readonly shots?: number;
  readonly culSecs?: number;
}

/**
 * Gagnants d'une partie aux gorgées : ceux qui ont le moins bu, ex æquo compris.
 * `undefined` quand rien ne départage la table (partie seule, ou tous à égalité).
 */
export function getLeastDrinkers(scores: readonly RankedScore[]): readonly number[] | undefined {
  const totals = scores.map(
    (score) =>
      score.drunk + (score.shots ?? 0) * SHOT_SIPS + (score.culSecs ?? 0) * CUL_SEC_SIPS,
  );
  const best = Math.min(...totals);
  const winners = totals.flatMap((total, index) => (total === best ? [index] : []));
  return winners.length === 0 || winners.length === totals.length ? undefined : winners;
}

/** Ceux qui ont le plus haut score (courses gagnées, gorgées distribuées), ex æquo compris. */
export function getTopScorers(scores: readonly number[]): readonly number[] | undefined {
  const best = Math.max(0, ...scores);
  const winners = scores.flatMap((score, index) => (score === best ? [index] : []));
  return best === 0 || winners.length === scores.length ? undefined : winners;
}

/** Gagnants d'une table de cartes, ou `undefined` si le jeu ne suit pas les joueurs. */
export function getCardTabletopWinners(state: CardTabletopState): readonly number[] | undefined {
  if (state.horseWins) return getTopScorers(state.horseWins);
  return state.players ? getLeastDrinkers(state.players.scores) : undefined;
}
