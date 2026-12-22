import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng, rollDie } from './dice.js';
import { clampLocalPlayerCount, type DieValue, type Rng } from './types.js';

export type DuelsDifficulty = Extract<DifficultyLevel, 'souka' | 'india' | 'nico'>;

export type DuelsPhase = 'rolling' | 'choosing_target' | 'challenging' | 'round_over' | 'finished';

export interface DuelsRollEvaluation {
  readonly die1: DieValue;
  readonly die2: DieValue;
  readonly sum: number;
  readonly isPair: boolean;
  readonly pairFace: DieValue | null;
  readonly isValid: boolean;
  readonly strengthRank: number;
  readonly addedSips: number;
  readonly label: string;
}

export interface DuelsPlayerStats {
  readonly sips: number;
  readonly culSec: number;
}

export type DuelsOutcomeKind =
  | 'qualified'
  | 'raised'
  | 'null_roll'
  | 'duel_lost'
  | 'triple_null_cul_sec';

export interface DuelsOutcome {
  readonly kind: DuelsOutcomeKind;
  readonly playerIndex: number;
  readonly sips: number;
  readonly culSec: boolean;
}

export interface DuelsState {
  readonly difficulty: DuelsDifficulty;
  readonly playerCount: number;
  readonly roundNumber: number;
  readonly phase: DuelsPhase;
  readonly activePlayerIndex: number;
  readonly challengerIndex: number | null;
  readonly targetPlayerIndex: number | null;
  readonly barStrengthRank: number | null;
  readonly barRoll: DuelsRollEvaluation | null;
  readonly potSips: number;
  readonly consecutiveNullRolls: number;
  readonly drinkingPlayerIndices: readonly number[];
  readonly lastRoll: DuelsRollEvaluation | null;
  readonly lastOutcome: DuelsOutcome | null;
  readonly loserIndex: number | null;
  readonly duelChainCount: number;
  readonly playerStats: readonly DuelsPlayerStats[];
}

export interface CreateDuelsOptions {
  readonly playerCount?: number;
  readonly difficulty?: DifficultyLevel;
}

export interface ChallengeTargetOptions {
  readonly allowDrinkingOverride?: boolean;
}

export function normalizeDuelsDifficulty(level?: DifficultyLevel): DuelsDifficulty {
  if (level === 'souka' || level === 'india' || level === 'nico') {
    return level;
  }
  return 'india';
}

export function evaluateDuelsRoll(
  die1: DieValue,
  die2: DieValue,
  difficulty: DuelsDifficulty,
): DuelsRollEvaluation {
  const sum = die1 + die2;
  const isPair = die1 === die2;
  const isSevenNineEleven = sum === 7 || sum === 9 || sum === 11;

  if (isPair) {
    const strengthRank = difficulty === 'souka' ? die1 : 1;
    const addedSips = difficulty === 'souka' ? die1 : die1 * 2;
    return {
      die1,
      die2,
      sum,
      isPair: true,
      pairFace: die1,
      isValid: true,
      strengthRank,
      addedSips,
      label: `Paire de ${die1}`,
    };
  }

  if (isSevenNineEleven) {
    return {
      die1,
      die2,
      sum,
      isPair: false,
      pairFace: null,
      isValid: true,
      strengthRank: 0,
      addedSips: 2,
      label: `Somme ${sum}`,
    };
  }

  return {
    die1,
    die2,
    sum,
    isPair: false,
    pairFace: null,
    isValid: false,
    strengthRank: -1,
    addedSips: 0,
    label: `Jet nul (${sum})`,
  };
}

function createInitialStats(playerCount: number): DuelsPlayerStats[] {
  return Array.from({ length: playerCount }, () => ({
    sips: 0,
    culSec: 0,
  }));
}

function addDrinkingPlayer(list: readonly number[], playerIndex: number): number[] {
  if (list.includes(playerIndex)) {
    return [...list];
  }
  return [...list, playerIndex];
}

export function createDuelsState(options: CreateDuelsOptions = {}): DuelsState {
  const playerCount = clampLocalPlayerCount(options.playerCount ?? 3, 2, 12);
  return {
    difficulty: normalizeDuelsDifficulty(options.difficulty),
    playerCount,
    roundNumber: 1,
    phase: 'rolling',
    activePlayerIndex: 0,
    challengerIndex: null,
    targetPlayerIndex: null,
    barStrengthRank: null,
    barRoll: null,
    potSips: 0,
    consecutiveNullRolls: 0,
    drinkingPlayerIndices: [],
    lastRoll: null,
    lastOutcome: null,
    loserIndex: null,
    duelChainCount: 0,
    playerStats: createInitialStats(playerCount),
  };
}

export function setDuelsDifficulty(state: DuelsState, level: DifficultyLevel): DuelsState {
  if (state.phase !== 'rolling' || state.potSips > 0) {
    return state;
  }
  const difficulty = normalizeDuelsDifficulty(level);
  if (difficulty === state.difficulty) {
    return state;
  }
  return {
    ...state,
    difficulty,
    consecutiveNullRolls: difficulty === 'nico' ? state.consecutiveNullRolls : 0,
  };
}

export function setDuelsPlayerCount(state: DuelsState, nextCount: number): DuelsState {
  if (state.phase !== 'rolling' || state.potSips > 0) {
    return state;
  }
  const playerCount = clampLocalPlayerCount(nextCount, 2, 12);
  if (playerCount === state.playerCount) {
    return state;
  }
  const playerStats = Array.from({ length: playerCount }, (_, idx) => {
    return state.playerStats[idx] ?? { sips: 0, culSec: 0 };
  });
  return {
    ...state,
    playerCount,
    activePlayerIndex: state.activePlayerIndex % playerCount,
    drinkingPlayerIndices: state.drinkingPlayerIndices.filter((idx) => idx < playerCount),
    playerStats,
  };
}

export function toggleDuelsPlayerDrinking(state: DuelsState, playerIndex: number): DuelsState {
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex >= state.playerCount) {
    return state;
  }
  const exists = state.drinkingPlayerIndices.includes(playerIndex);
  const drinkingPlayerIndices = exists
    ? state.drinkingPlayerIndices.filter((idx) => idx !== playerIndex)
    : [...state.drinkingPlayerIndices, playerIndex];
  return {
    ...state,
    drinkingPlayerIndices,
  };
}

export function getValidDuelsTargets(
  state: DuelsState,
  options: ChallengeTargetOptions = {},
): readonly number[] {
  const allowTwoPlayerOverride =
    options.allowDrinkingOverride === true && state.playerCount === 2;
  const targets: number[] = [];
  for (let idx = 0; idx < state.playerCount; idx += 1) {
    if (idx === state.activePlayerIndex) {
      continue;
    }
    if (!allowTwoPlayerOverride && state.drinkingPlayerIndices.includes(idx)) {
      continue;
    }
    targets.push(idx);
  }
  return targets;
}

export function rollDuelsTurn(state: DuelsState, rng: Rng = createDefaultRng()): DuelsState {
  if (state.phase !== 'rolling' && state.phase !== 'challenging') {
    return state;
  }
  const die1 = rollDie(rng);
  const die2 = rollDie(rng);
  const evaluation = evaluateDuelsRoll(die1, die2, state.difficulty);
  const actor = state.activePlayerIndex;

  if (state.phase === 'rolling') {
    if (evaluation.isValid) {
      return {
        ...state,
        phase: 'choosing_target',
        barStrengthRank: evaluation.strengthRank,
        barRoll: evaluation,
        potSips: state.potSips + evaluation.addedSips,
        consecutiveNullRolls: 0,
        lastRoll: evaluation,
        lastOutcome: {
          kind: 'qualified',
          playerIndex: actor,
          sips: evaluation.addedSips,
          culSec: false,
        },
        duelChainCount: 1,
      };
    }

    const nextNulls = state.difficulty === 'nico' ? state.consecutiveNullRolls + 1 : 0;
    if (state.difficulty === 'nico' && nextNulls >= 3) {
      const playerStats = state.playerStats.map((entry, idx) =>
        idx === actor ? { ...entry, culSec: entry.culSec + 1 } : entry,
      );
      return {
        ...state,
        phase: 'round_over',
        consecutiveNullRolls: 0,
        drinkingPlayerIndices: addDrinkingPlayer(state.drinkingPlayerIndices, actor),
        lastRoll: evaluation,
        lastOutcome: {
          kind: 'triple_null_cul_sec',
          playerIndex: actor,
          sips: 0,
          culSec: true,
        },
        loserIndex: actor,
        playerStats,
      };
    }

    return {
      ...state,
      consecutiveNullRolls: nextNulls,
      lastRoll: evaluation,
      lastOutcome: {
        kind: 'null_roll',
        playerIndex: actor,
        sips: 0,
        culSec: false,
      },
    };
  }

  // phase === 'challenging'
  const requiredRank = state.barStrengthRank ?? 0;
  if (evaluation.isValid && evaluation.strengthRank >= requiredRank) {
    return {
      ...state,
      phase: 'choosing_target',
      challengerIndex: null,
      targetPlayerIndex: null,
      barStrengthRank: evaluation.strengthRank,
      barRoll: evaluation,
      potSips: state.potSips + evaluation.addedSips,
      consecutiveNullRolls: 0,
      lastRoll: evaluation,
      lastOutcome: {
        kind: 'raised',
        playerIndex: actor,
        sips: evaluation.addedSips,
        culSec: false,
      },
      duelChainCount: state.duelChainCount + 1,
    };
  }

  // Défi raté (jet nul ou moins fort)
  const nextNulls =
    !evaluation.isValid && state.difficulty === 'nico' ? state.consecutiveNullRolls + 1 : 0;
  if (!evaluation.isValid && state.difficulty === 'nico' && nextNulls >= 3) {
    const playerStats = state.playerStats.map((entry, idx) =>
      idx === actor ? { ...entry, sips: entry.sips + state.potSips, culSec: entry.culSec + 1 } : entry,
    );
    return {
      ...state,
      phase: 'round_over',
      consecutiveNullRolls: 0,
      drinkingPlayerIndices: addDrinkingPlayer(state.drinkingPlayerIndices, actor),
      lastRoll: evaluation,
      lastOutcome: {
        kind: 'triple_null_cul_sec',
        playerIndex: actor,
        sips: state.potSips,
        culSec: true,
      },
      loserIndex: actor,
      playerStats,
    };
  }

  const playerStats = state.playerStats.map((entry, idx) =>
    idx === actor ? { ...entry, sips: entry.sips + state.potSips } : entry,
  );
  return {
    ...state,
    phase: 'round_over',
    consecutiveNullRolls: nextNulls,
    drinkingPlayerIndices: addDrinkingPlayer(state.drinkingPlayerIndices, actor),
    lastRoll: evaluation,
    lastOutcome: {
      kind: 'duel_lost',
      playerIndex: actor,
      sips: state.potSips,
      culSec: false,
    },
    loserIndex: actor,
    playerStats,
  };
}

export function challengeDuelsTarget(
  state: DuelsState,
  targetPlayerIndex: number,
  options: ChallengeTargetOptions = {},
): DuelsState {
  if (state.phase !== 'choosing_target') {
    return state;
  }
  if (
    !Number.isInteger(targetPlayerIndex) ||
    targetPlayerIndex < 0 ||
    targetPlayerIndex >= state.playerCount ||
    targetPlayerIndex === state.activePlayerIndex
  ) {
    return state;
  }
  const allowTwoPlayerOverride =
    options.allowDrinkingOverride === true && state.playerCount === 2;
  if (!allowTwoPlayerOverride && state.drinkingPlayerIndices.includes(targetPlayerIndex)) {
    return state;
  }

  return {
    ...state,
    phase: 'challenging',
    challengerIndex: state.activePlayerIndex,
    targetPlayerIndex,
    activePlayerIndex: targetPlayerIndex,
  };
}

export function nextDuelsRound(state: DuelsState): DuelsState {
  if (state.phase !== 'round_over') {
    return state;
  }
  const nextStarter =
    state.loserIndex !== null ? (state.loserIndex + 1) % state.playerCount : 0;
  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    phase: 'rolling',
    activePlayerIndex: nextStarter,
    challengerIndex: null,
    targetPlayerIndex: null,
    barStrengthRank: null,
    barRoll: null,
    potSips: 0,
    lastRoll: null,
    lastOutcome: null,
    loserIndex: null,
    duelChainCount: 0,
  };
}

export function finishDuelsGame(state: DuelsState): DuelsState {
  if (state.phase === 'finished') {
    return state;
  }
  return {
    ...state,
    phase: 'finished',
  };
}
