import type { DifficultyLevel } from '../catalog/types.js';

export type DieValue = 1 | 2 | 3 | 4 | 5 | 6;

export type Rng = () => number;

export type SupportedLocalGameSlug =
  | 'kinito'
  | 'precho'
  | 'finito'
  | 'jeu-des-duels'
  | 'chiffou-doigts'
  | 'wizz-wazz-wouzz';

export type LocalGameStatus = 'en_cours' | 'terminee' | 'abandonnee';

export interface LocalGameFinishSummary {
  readonly gameSlug: SupportedLocalGameSlug;
  readonly difficulty: DifficultyLevel;
  readonly status: Exclude<LocalGameStatus, 'en_cours'>;
  readonly outcome: string;
  readonly playerCount: number;
  /** Indices des gagnants, absents quand rien ne départage les joueurs. */
  readonly winners?: readonly number[] | undefined;
  readonly duration_s: number;
}

export interface LocalPlayerLabel {
  readonly index: number;
  readonly label: string;
}

export function getAnonymousPlayerLabel(index: number): string {
  return `Joueur ${index + 1}`;
}

export function clampLocalPlayerCount(count: number, min = 2, max = 12): number {
  if (!Number.isFinite(count)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(count)));
}
