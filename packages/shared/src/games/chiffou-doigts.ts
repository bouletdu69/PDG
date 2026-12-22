import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng, rollDieSides } from './dice.js';
import { clampLocalPlayerCount, type Rng } from './types.js';

export type ChiffouVariantSlug = 'chiffou-doigts' | 'chifoudoigt-v2';

export type ChiffouDifficulty = Extract<DifficultyLevel, 'souka' | 'india' | 'nico'>;

export interface ChiffouDiceSpec {
  readonly diceCount: 0 | 1 | 2;
  readonly dieSides: 6 | 12 | null;
  readonly baseMultiplier: 1 | 5;
}

export interface ChiffouRollResult {
  readonly dice: readonly number[];
  readonly total: number;
  readonly sips: number;
}

export interface ChiffouPlayerStats {
  readonly exits: number;
  readonly losses: number;
  readonly sipsDrunk: number;
  readonly sipsGiven: number;
}

export type ChiffouPhase = 'playing' | 'awaiting_penalty_roll' | 'round_over' | 'finished';

export interface ChiffouState {
  readonly variantSlug: ChiffouVariantSlug;
  readonly difficulty: ChiffouDifficulty;
  readonly playerCount: number;
  readonly roundNumber: number;
  readonly activePlayerIndices: readonly number[];
  readonly eliminatedPlayerIndices: readonly number[];
  readonly lastEliminatedIndex: number | null;
  readonly loserIndex: number | null;
  readonly tierRoll: ChiffouRollResult | null;
  readonly finalRoll: ChiffouRollResult | null;
  readonly twoFingersRuleActive: boolean;
  readonly maxPossibleFingers: number;
  readonly phase: ChiffouPhase;
  readonly playerStats: readonly ChiffouPlayerStats[];
}

export interface CreateChiffouOptions {
  readonly variantSlug: ChiffouVariantSlug;
  readonly playerCount?: number;
  readonly difficulty?: DifficultyLevel;
}

export function normalizeChiffouDifficulty(
  variantSlug: ChiffouVariantSlug,
  level?: DifficultyLevel,
): ChiffouDifficulty {
  if (variantSlug === 'chifoudoigt-v2') {
    return level === 'nico' ? 'nico' : 'india';
  }
  if (level === 'souka' || level === 'india' || level === 'nico') {
    return level;
  }
  return 'india';
}

export function getChiffouDiceSpec(
  variantSlug: ChiffouVariantSlug,
  difficulty: ChiffouDifficulty,
): ChiffouDiceSpec {
  if (variantSlug === 'chifoudoigt-v2') {
    return difficulty === 'nico'
      ? { diceCount: 2, dieSides: 6, baseMultiplier: 1 }
      : { diceCount: 1, dieSides: 6, baseMultiplier: 1 };
  }
  if (difficulty === 'souka') {
    return { diceCount: 0, dieSides: null, baseMultiplier: 5 };
  }
  if (difficulty === 'nico') {
    return { diceCount: 1, dieSides: 12, baseMultiplier: 5 };
  }
  return { diceCount: 1, dieSides: 6, baseMultiplier: 5 };
}

function buildActiveIndices(playerCount: number): number[] {
  return Array.from({ length: playerCount }, (_, idx) => idx);
}

function createInitialStats(playerCount: number): ChiffouPlayerStats[] {
  return Array.from({ length: playerCount }, () => ({
    exits: 0,
    losses: 0,
    sipsDrunk: 0,
    sipsGiven: 0,
  }));
}

function computeFingerState(remainingCount: number): {
  readonly twoFingersRuleActive: boolean;
  readonly maxPossibleFingers: number;
} {
  if (remainingCount === 2) {
    return {
      twoFingersRuleActive: true,
      maxPossibleFingers: 4,
    };
  }
  return {
    twoFingersRuleActive: false,
    maxPossibleFingers: Math.max(0, remainingCount),
  };
}

export function createChiffouState(options: CreateChiffouOptions): ChiffouState {
  const playerCount = clampLocalPlayerCount(options.playerCount ?? 4, 3, 16);
  const difficulty = normalizeChiffouDifficulty(options.variantSlug, options.difficulty);
  const fingerState = computeFingerState(playerCount);

  return {
    variantSlug: options.variantSlug,
    difficulty,
    playerCount,
    roundNumber: 1,
    activePlayerIndices: buildActiveIndices(playerCount),
    eliminatedPlayerIndices: [],
    lastEliminatedIndex: null,
    loserIndex: null,
    tierRoll: null,
    finalRoll: null,
    twoFingersRuleActive: fingerState.twoFingersRuleActive,
    maxPossibleFingers: fingerState.maxPossibleFingers,
    phase: 'playing',
    playerStats: createInitialStats(playerCount),
  };
}

export function setChiffouDifficulty(state: ChiffouState, level: DifficultyLevel): ChiffouState {
  if (state.phase !== 'playing') {
    return state;
  }
  const difficulty = normalizeChiffouDifficulty(state.variantSlug, level);
  if (difficulty === state.difficulty) {
    return state;
  }
  return {
    ...state,
    difficulty,
    tierRoll: null,
  };
}

export function setChiffouPlayerCount(state: ChiffouState, nextCount: number): ChiffouState {
  if (state.phase !== 'playing' || state.eliminatedPlayerIndices.length > 0) {
    return state;
  }
  const playerCount = clampLocalPlayerCount(nextCount, 3, 16);
  if (playerCount === state.playerCount) {
    return state;
  }
  const fingerState = computeFingerState(playerCount);
  const playerStats = Array.from({ length: playerCount }, (_, idx) => {
    return state.playerStats[idx] ?? { exits: 0, losses: 0, sipsDrunk: 0, sipsGiven: 0 };
  });
  return {
    ...state,
    playerCount,
    activePlayerIndices: buildActiveIndices(playerCount),
    twoFingersRuleActive: fingerState.twoFingersRuleActive,
    maxPossibleFingers: fingerState.maxPossibleFingers,
    playerStats,
  };
}

/**
 * Pour Chifoudoigt v2 : lance le dé (1d6 ou 2d6) avant chaque palier de joueurs.
 */
export function rollChiffouTierDie(
  state: ChiffouState,
  rng: Rng = createDefaultRng(),
): ChiffouState {
  if (state.variantSlug !== 'chifoudoigt-v2' || state.phase !== 'playing') {
    return state;
  }
  const spec = getChiffouDiceSpec(state.variantSlug, state.difficulty);
  if (!spec.dieSides || spec.diceCount === 0) {
    return state;
  }
  const dice: number[] = [];
  for (let i = 0; i < spec.diceCount; i += 1) {
    dice.push(rollDieSides(spec.dieSides, rng));
  }
  const total = dice.reduce((sum, val) => sum + val, 0);
  return {
    ...state,
    tierRoll: {
      dice,
      total,
      sips: total * spec.baseMultiplier,
    },
  };
}

export function markChiffouExactGuess(state: ChiffouState, playerIndex: number): ChiffouState {
  if (state.phase !== 'playing' || !state.activePlayerIndices.includes(playerIndex)) {
    return state;
  }

  const nextActive = state.activePlayerIndices.filter((idx) => idx !== playerIndex);
  const nextEliminated = [...state.eliminatedPlayerIndices, playerIndex];
  const fingerState = computeFingerState(nextActive.length);
  const sipsGivenThisTier =
    state.variantSlug === 'chifoudoigt-v2' && state.tierRoll ? state.tierRoll.sips : 0;

  let playerStats = state.playerStats.map((entry, idx) =>
    idx === playerIndex
      ? {
          ...entry,
          exits: entry.exits + 1,
          sipsGiven: entry.sipsGiven + sipsGivenThisTier,
        }
      : entry,
  );

  if (nextActive.length === 1) {
    const loserIndex = nextActive[0]!;
    if (state.variantSlug === 'chiffou-doigts') {
      const spec = getChiffouDiceSpec(state.variantSlug, state.difficulty);
      if (spec.diceCount === 0) {
        // Souka : 5 gorgées fixes sans dé.
        playerStats = playerStats.map((entry, idx) =>
          idx === loserIndex
            ? { ...entry, losses: entry.losses + 1, sipsDrunk: entry.sipsDrunk + spec.baseMultiplier }
            : entry,
        );
        return {
          ...state,
          activePlayerIndices: nextActive,
          eliminatedPlayerIndices: nextEliminated,
          lastEliminatedIndex: playerIndex,
          loserIndex,
          tierRoll: null,
          finalRoll: { dice: [], total: 1, sips: spec.baseMultiplier },
          twoFingersRuleActive: false,
          maxPossibleFingers: 0,
          phase: 'round_over',
          playerStats,
        };
      }

      // India / Nico : attente du lancer de dé multiplicateur (5×d6 ou 5×d12).
      return {
        ...state,
        activePlayerIndices: nextActive,
        eliminatedPlayerIndices: nextEliminated,
        lastEliminatedIndex: playerIndex,
        loserIndex,
        tierRoll: null,
        finalRoll: null,
        twoFingersRuleActive: false,
        maxPossibleFingers: 0,
        phase: 'awaiting_penalty_roll',
        playerStats,
      };
    }

    // Chifoudoigt v2 : manche terminée une fois le dernier joueur restant.
    playerStats = playerStats.map((entry, idx) =>
      idx === loserIndex ? { ...entry, losses: entry.losses + 1 } : entry,
    );
    return {
      ...state,
      activePlayerIndices: nextActive,
      eliminatedPlayerIndices: nextEliminated,
      lastEliminatedIndex: playerIndex,
      loserIndex,
      tierRoll: null,
      twoFingersRuleActive: false,
      maxPossibleFingers: 0,
      phase: 'round_over',
      playerStats,
    };
  }

  return {
    ...state,
    activePlayerIndices: nextActive,
    eliminatedPlayerIndices: nextEliminated,
    lastEliminatedIndex: playerIndex,
    tierRoll: null,
    twoFingersRuleActive: fingerState.twoFingersRuleActive,
    maxPossibleFingers: fingerState.maxPossibleFingers,
    playerStats,
  };
}

/**
 * Pour Chiffou-doigts classique (India d6 / Nico d12) : lance le dé final du dernier perdant.
 */
export function rollChiffouPenaltyDie(
  state: ChiffouState,
  rng: Rng = createDefaultRng(),
): ChiffouState {
  if (
    state.variantSlug !== 'chiffou-doigts' ||
    state.phase !== 'awaiting_penalty_roll' ||
    state.loserIndex === null
  ) {
    return state;
  }
  const spec = getChiffouDiceSpec(state.variantSlug, state.difficulty);
  if (!spec.dieSides || spec.diceCount === 0) {
    return state;
  }

  const dice: number[] = [];
  for (let i = 0; i < spec.diceCount; i += 1) {
    dice.push(rollDieSides(spec.dieSides, rng));
  }
  const total = dice.reduce((sum, val) => sum + val, 0);
  const sips = total * spec.baseMultiplier;
  const loserIndex = state.loserIndex;

  const playerStats = state.playerStats.map((entry, idx) =>
    idx === loserIndex
      ? { ...entry, losses: entry.losses + 1, sipsDrunk: entry.sipsDrunk + sips }
      : entry,
  );

  return {
    ...state,
    finalRoll: { dice, total, sips },
    phase: 'round_over',
    playerStats,
  };
}

export function nextChiffouRound(state: ChiffouState): ChiffouState {
  if (state.phase !== 'round_over') {
    return state;
  }
  const fingerState = computeFingerState(state.playerCount);
  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    activePlayerIndices: buildActiveIndices(state.playerCount),
    eliminatedPlayerIndices: [],
    lastEliminatedIndex: null,
    loserIndex: null,
    tierRoll: null,
    finalRoll: null,
    twoFingersRuleActive: fingerState.twoFingersRuleActive,
    maxPossibleFingers: fingerState.maxPossibleFingers,
    phase: 'playing',
  };
}

export function finishChiffouGame(state: ChiffouState): ChiffouState {
  if (state.phase === 'finished') {
    return state;
  }
  return {
    ...state,
    phase: 'finished',
  };
}
