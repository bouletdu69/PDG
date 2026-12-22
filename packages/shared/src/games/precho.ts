import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng, rollDie } from './dice.js';
import { clampLocalPlayerCount, type DieValue, type Rng } from './types.js';

export type PrechoDifficulty = Extract<DifficultyLevel, 'souka' | 'india' | 'nico'>;

export type CapsuleFace = 'up' | 'down';

export type PrechoOutcomeKind =
  | 'give'
  | 'drink'
  | 'become_precho'
  | 'exit_precho'
  | 'precho_unchanged'
  | 'weird_figure';

export interface PrechoTurnResult {
  readonly turnNumber: number;
  readonly playerIndex: number;
  readonly capsules: readonly [CapsuleFace, CapsuleFace];
  readonly dice: readonly DieValue[];
  readonly kind: PrechoOutcomeKind;
  readonly sips: number;
  readonly prechoPlayerIndexAfter: number | null;
}

export interface PrechoState {
  readonly difficulty: PrechoDifficulty;
  readonly playerCount: number;
  readonly currentPlayerIndex: number;
  readonly prechoPlayerIndex: number | null;
  readonly turnNumber: number;
  readonly totalSipsGiven: number;
  readonly totalSipsDrunk: number;
  readonly lastResult: PrechoTurnResult | null;
  readonly history: readonly PrechoTurnResult[];
  readonly phase: 'playing' | 'finished';
}

export interface CreatePrechoOptions {
  readonly playerCount?: number;
  readonly difficulty?: DifficultyLevel;
}

const PRECHO_HISTORY_LIMIT = 8;

export function normalizePrechoDifficulty(level?: DifficultyLevel): PrechoDifficulty {
  if (level === 'souka' || level === 'india' || level === 'nico') {
    return level;
  }
  return 'india';
}

export function getPrechoDiceCount(difficulty: PrechoDifficulty): 0 | 1 | 2 {
  if (difficulty === 'souka') return 0;
  if (difficulty === 'india') return 1;
  return 2;
}

export function rollCapsule(rng: Rng = createDefaultRng()): CapsuleFace {
  return rng() < 0.5 ? 'up' : 'down';
}

export function createPrechoState(options: CreatePrechoOptions = {}): PrechoState {
  return {
    difficulty: normalizePrechoDifficulty(options.difficulty),
    playerCount: clampLocalPlayerCount(options.playerCount ?? 3, 2, 12),
    currentPlayerIndex: 0,
    prechoPlayerIndex: null,
    turnNumber: 0,
    totalSipsGiven: 0,
    totalSipsDrunk: 0,
    lastResult: null,
    history: [],
    phase: 'playing',
  };
}

export function setPrechoDifficulty(state: PrechoState, level: DifficultyLevel): PrechoState {
  if (state.phase === 'finished') {
    return state;
  }
  const difficulty = normalizePrechoDifficulty(level);
  if (difficulty === state.difficulty) {
    return state;
  }
  return {
    ...state,
    difficulty,
  };
}

export function setPrechoPlayerCount(state: PrechoState, nextCount: number): PrechoState {
  if (state.phase === 'finished') {
    return state;
  }
  const playerCount = clampLocalPlayerCount(nextCount, 2, 12);
  if (playerCount === state.playerCount) {
    return state;
  }
  return {
    ...state,
    playerCount,
    currentPlayerIndex: state.currentPlayerIndex % playerCount,
    prechoPlayerIndex:
      state.prechoPlayerIndex !== null && state.prechoPlayerIndex < playerCount
        ? state.prechoPlayerIndex
        : null,
  };
}

function appendHistory(
  history: readonly PrechoTurnResult[],
  entry: PrechoTurnResult,
): PrechoTurnResult[] {
  const next = [entry, ...history];
  return next.length > PRECHO_HISTORY_LIMIT ? next.slice(0, PRECHO_HISTORY_LIMIT) : next;
}

export function rollPrechoTurn(state: PrechoState, rng: Rng = createDefaultRng()): PrechoState {
  if (state.phase === 'finished') {
    return state;
  }

  const capsule1 = rollCapsule(rng);
  const capsule2 = rollCapsule(rng);
  const diceCount = getPrechoDiceCount(state.difficulty);
  const dice: DieValue[] = [];
  for (let i = 0; i < diceCount; i += 1) {
    dice.push(rollDie(rng));
  }

  const rawSipValue = diceCount === 0 ? 1 : dice.reduce((sum, die) => sum + die, 0);
  const turnNumber = state.turnNumber + 1;
  const playerIndex = state.currentPlayerIndex;

  let kind: PrechoOutcomeKind;
  let sips = 0;
  let prechoPlayerIndexAfter = state.prechoPlayerIndex;
  let totalSipsGiven = state.totalSipsGiven;
  let totalSipsDrunk = state.totalSipsDrunk;

  if (capsule1 === 'up' && capsule2 === 'up') {
    kind = 'give';
    sips = rawSipValue;
    totalSipsGiven += sips;
  } else if (capsule1 === 'down' && capsule2 === 'down') {
    kind = 'drink';
    sips = rawSipValue;
    totalSipsDrunk += sips;
  } else {
    // 1 capsule à l'endroit et 1 à l'envers
    if (state.prechoPlayerIndex === null) {
      kind = 'become_precho';
      prechoPlayerIndexAfter = playerIndex;
    } else if (state.prechoPlayerIndex === playerIndex) {
      kind = 'exit_precho';
      prechoPlayerIndexAfter = null;
    } else {
      kind = 'precho_unchanged';
    }
  }

  const result: PrechoTurnResult = {
    turnNumber,
    playerIndex,
    capsules: [capsule1, capsule2],
    dice,
    kind,
    sips,
    prechoPlayerIndexAfter,
  };

  return {
    ...state,
    turnNumber,
    currentPlayerIndex: (playerIndex + 1) % state.playerCount,
    prechoPlayerIndex: prechoPlayerIndexAfter,
    totalSipsGiven,
    totalSipsDrunk,
    lastResult: result,
    history: appendHistory(state.history, result),
  };
}

/**
 * Règle commune (28/02/2025) : capsules emboîtées ou dé dans une capsule = la table décide la sentence.
 */
export function triggerPrechoWeirdFigure(state: PrechoState): PrechoState {
  if (state.phase === 'finished') {
    return state;
  }
  const turnNumber = state.turnNumber + 1;
  const playerIndex = state.currentPlayerIndex;
  const result: PrechoTurnResult = {
    turnNumber,
    playerIndex,
    capsules: ['up', 'down'],
    dice: [],
    kind: 'weird_figure',
    sips: 0,
    prechoPlayerIndexAfter: state.prechoPlayerIndex,
  };
  return {
    ...state,
    turnNumber,
    currentPlayerIndex: (playerIndex + 1) % state.playerCount,
    lastResult: result,
    history: appendHistory(state.history, result),
  };
}

export function finishPrechoGame(state: PrechoState): PrechoState {
  if (state.phase === 'finished') {
    return state;
  }
  return {
    ...state,
    phase: 'finished',
  };
}
