import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng, rollDie } from './dice.js';
import type { DieValue, Rng } from './types.js';

export type ChiffouDifficulty = Extract<DifficultyLevel, 'souka' | 'india' | 'nico'>;

export type ChiffouPhase = 'playing' | 'finished';

export interface ChiffouRollResult {
  readonly dice: readonly DieValue[];
  readonly total: number;
}

/** Le jeu se joue à la voix : le téléphone ne garde que le dé des gorgées. */
export interface ChiffouState {
  readonly difficulty: ChiffouDifficulty;
  readonly playerCount: number;
  readonly phase: ChiffouPhase;
  readonly rollCount: number;
  readonly roll: ChiffouRollResult | null;
}

export const CHIFFOU_LOSER_SIPS = 5;
export const CHIFFOU_MIN_PLAYERS = 3;

export function getChiffouDiceCount(difficulty: ChiffouDifficulty): 0 | 1 | 2 {
  if (difficulty === 'souka') return 0;
  return difficulty === 'nico' ? 2 : 1;
}

export function createChiffouState(difficulty: DifficultyLevel = 'souka'): ChiffouState {
  return {
    difficulty: difficulty === 'unique' ? 'souka' : difficulty,
    playerCount: CHIFFOU_MIN_PLAYERS,
    phase: 'playing',
    rollCount: 0,
    roll: null,
  };
}

export function setChiffouDifficulty(
  state: ChiffouState,
  difficulty: ChiffouDifficulty,
): ChiffouState {
  if (state.phase !== 'playing' || state.difficulty === difficulty) return state;
  return { ...state, difficulty, roll: null };
}

/** India / Nico : fixe les gorgées que distribue le prochain joueur qui sort. */
export function rollChiffouDice(state: ChiffouState, rng: Rng = createDefaultRng()): ChiffouState {
  const count = getChiffouDiceCount(state.difficulty);
  if (state.phase !== 'playing' || count === 0) return state;
  const dice = Array.from({ length: count }, () => rollDie(rng));
  return {
    ...state,
    rollCount: state.rollCount + 1,
    roll: { dice, total: dice.reduce<number>((sum, value) => sum + value, 0) },
  };
}

export function finishChiffouGame(state: ChiffouState): ChiffouState {
  return state.phase === 'finished' ? state : { ...state, phase: 'finished' };
}
