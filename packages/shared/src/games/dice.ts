import type { DieValue, Rng } from './types.js';

/**
 * Générateur pseudo-aléatoire par défaut (utilise `crypto.getRandomValues` si disponible).
 */
export function createDefaultRng(): Rng {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    return () => {
      globalThis.crypto.getRandomValues(buffer);
      return (buffer[0] ?? 0) / 0x1_0000_0000;
    };
  }
  return () => Math.random();
}

export function rollDieSides(sides: number, rng: Rng = createDefaultRng()): number {
  if (!Number.isInteger(sides) || sides < 2) {
    throw new RangeError(`Nombre de faces invalide : ${sides}`);
  }
  const sample = rng();
  const clamped = Number.isFinite(sample) ? Math.min(0.999999999999, Math.max(0, sample)) : 0;
  return Math.floor(clamped * sides) + 1;
}

export function rollDie(rng: Rng = createDefaultRng()): DieValue {
  return rollDieSides(6, rng) as DieValue;
}

export interface TwoDiceRoll {
  readonly die1: DieValue;
  readonly die2: DieValue;
  readonly score: number;
}

export function normalizeKinitoScore(die1: DieValue, die2: DieValue): number {
  const high = Math.max(die1, die2);
  const low = Math.min(die1, die2);
  return high * 10 + low;
}

export function rollTwoDice(rng: Rng = createDefaultRng()): TwoDiceRoll {
  const die1 = rollDie(rng);
  const die2 = rollDie(rng);
  return {
    die1,
    die2,
    score: normalizeKinitoScore(die1, die2),
  };
}

/**
 * Ordre croissant strict des 21 scores possibles du Kinito :
 * - Normaux : 31 < 32 < 41 < 42 < 43 < 51 < 52 < 53 < 54 < 61 < 62 < 63 < 64
 * - Paires  : 11 < 22 < 33 < 44 < 55 < 66
 * - Kinito  : 21 et 65 (égal au sommet)
 */
export const NORMAL_KINITO_SCORES: readonly number[] = [
  31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64,
];

export const PAIR_KINITO_SCORES: readonly number[] = [11, 22, 33, 44, 55, 66];

export const KINITO_TOP_SCORES: readonly number[] = [21, 65];

export const ALL_KINITO_SCORES_ORDERED: readonly number[] = [
  ...NORMAL_KINITO_SCORES,
  ...PAIR_KINITO_SCORES,
  ...KINITO_TOP_SCORES,
];

const VALID_KINITO_SCORES = new Set<number>(ALL_KINITO_SCORES_ORDERED);

export function isValidKinitoScore(score: number): boolean {
  return VALID_KINITO_SCORES.has(score);
}

export function isKinitoScore(score: number): boolean {
  return score === 21 || score === 65;
}

export function isPairScore(score: number): boolean {
  return PAIR_KINITO_SCORES.includes(score);
}

export function getKinitoRank(score: number): number {
  if (!isValidKinitoScore(score)) {
    throw new RangeError(`Score Kinito invalide : ${score}`);
  }
  if (isKinitoScore(score)) {
    return 19;
  }
  const pairIndex = PAIR_KINITO_SCORES.indexOf(score);
  if (pairIndex !== -1) {
    return 13 + pairIndex;
  }
  return NORMAL_KINITO_SCORES.indexOf(score);
}

/**
 * Compare deux scores selon la hiérarchie du Kinito.
 * Retourne `< 0` si `a < b`, `0` si même rang (inclut égalité `21` / `65`), `> 0` si `a > b`.
 */
export function compareKinitoScores(a: number, b: number): number {
  return getKinitoRank(a) - getKinitoRank(b);
}

export type KinitoSipPenalty =
  | { readonly kind: 'sips'; readonly count: number; readonly reason: 'normal' | 'pair' }
  | { readonly kind: 'cul_sec'; readonly reason: 'kinito' | 'faute' };

export function getKinitoSipPenalty(score: number): KinitoSipPenalty {
  if (!isValidKinitoScore(score)) {
    throw new RangeError(`Score Kinito invalide : ${score}`);
  }
  if (isKinitoScore(score)) {
    return { kind: 'cul_sec', reason: 'kinito' };
  }
  if (isPairScore(score)) {
    const face = Math.floor(score / 10);
    return { kind: 'sips', count: face, reason: 'pair' };
  }
  return { kind: 'sips', count: 1, reason: 'normal' };
}

export function formatKinitoScoreLabel(score: number): string {
  if (isKinitoScore(score)) {
    return `${score} · Kinito !`;
  }
  if (isPairScore(score)) {
    const face = Math.floor(score / 10);
    return `${score} · Paire de ${face}`;
  }
  return String(score);
}

export function formatPenaltyLabel(penalty: KinitoSipPenalty): string {
  if (penalty.kind === 'cul_sec') {
    return penalty.reason === 'kinito' ? 'Cul sec (Kinito !)' : 'Cul sec (faute de jeu)';
  }
  return penalty.count > 1 ? `${penalty.count} gorgées (paire)` : '1 gorgée';
}

export function splitKinitoScoreToDice(score: number): readonly [DieValue, DieValue] | null {
  if (!isValidKinitoScore(score)) {
    return null;
  }
  const high = Math.floor(score / 10) as DieValue;
  const low = (score % 10) as DieValue;
  return [high, low];
}
