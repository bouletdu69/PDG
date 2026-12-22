import type { DifficultyLevel } from '../catalog/types.js';
import { compareKinitoScores, createDefaultRng, isKinitoScore, rollTwoDice, type TwoDiceRoll } from './dice.js';
import { clampLocalPlayerCount, type Rng } from './types.js';

export type FinitoDifficulty = Extract<DifficultyLevel, 'souka' | 'india' | 'nico'>;

export type FinitoPhase = 'rolling' | 'kinito_distribution' | 'duel' | 'round_over' | 'finished';

export interface FinitoPlayerStats {
  readonly sips: number;
  readonly culSec: number;
  readonly kinitosRolled: number;
}

export interface FinitoRollRecord {
  readonly playerIndex: number;
  readonly roll: TwoDiceRoll;
  readonly isDuel: boolean;
  readonly triggeredFiftyOne: boolean;
  readonly triggeredKinito: boolean;
}

export interface FinitoKinitoEvent {
  readonly fromPlayerIndex: number;
  readonly toPlayerIndex: number;
  readonly score: number;
}

export interface FinitoState {
  readonly difficulty: FinitoDifficulty;
  readonly playerCount: number;
  readonly roundNumber: number;
  readonly phase: FinitoPhase;
  readonly turnQueue: readonly number[];
  readonly activeQueuePosition: number;
  readonly roundRolls: Readonly<Record<number, TwoDiceRoll>>;
  readonly duelParticipants: readonly number[];
  readonly duelRolls: Readonly<Record<number, TwoDiceRoll>>;
  readonly lastRoll: FinitoRollRecord | null;
  readonly pendingKinitoFromIndex: number | null;
  readonly pendingKinitoScore: number | null;
  readonly returnPhaseAfterKinito: 'rolling' | 'duel';
  readonly loserIndex: number | null;
  readonly collectiveFiftyOneCount: number;
  readonly kinitoEvents: readonly FinitoKinitoEvent[];
  readonly playerStats: readonly FinitoPlayerStats[];
}

export interface CreateFinitoOptions {
  readonly playerCount?: number;
  readonly difficulty?: DifficultyLevel;
}

export function normalizeFinitoDifficulty(level?: DifficultyLevel): FinitoDifficulty {
  if (level === 'souka' || level === 'india' || level === 'nico') {
    return level;
  }
  return 'india';
}

function createInitialStats(playerCount: number): FinitoPlayerStats[] {
  return Array.from({ length: playerCount }, () => ({
    sips: 0,
    culSec: 0,
    kinitosRolled: 0,
  }));
}

function buildRoundQueue(playerCount: number, startIndex: number): number[] {
  return Array.from({ length: playerCount }, (_, offset) => (startIndex + offset) % playerCount);
}

export function createFinitoState(options: CreateFinitoOptions = {}): FinitoState {
  const playerCount = clampLocalPlayerCount(options.playerCount ?? 3, 2, 12);
  return {
    difficulty: normalizeFinitoDifficulty(options.difficulty),
    playerCount,
    roundNumber: 1,
    phase: 'rolling',
    turnQueue: buildRoundQueue(playerCount, 0),
    activeQueuePosition: 0,
    roundRolls: {},
    duelParticipants: [],
    duelRolls: {},
    lastRoll: null,
    pendingKinitoFromIndex: null,
    pendingKinitoScore: null,
    returnPhaseAfterKinito: 'rolling',
    loserIndex: null,
    collectiveFiftyOneCount: 0,
    kinitoEvents: [],
    playerStats: createInitialStats(playerCount),
  };
}

export function getFinitoCurrentPlayerIndex(state: FinitoState): number | null {
  if (state.phase === 'kinito_distribution') {
    return state.pendingKinitoFromIndex;
  }
  if (state.phase !== 'rolling' && state.phase !== 'duel') {
    return null;
  }
  return state.turnQueue[state.activeQueuePosition] ?? null;
}

export function setFinitoDifficulty(state: FinitoState, level: DifficultyLevel): FinitoState {
  if (state.phase === 'finished') {
    return state;
  }
  const difficulty = normalizeFinitoDifficulty(level);
  if (difficulty === state.difficulty) {
    return state;
  }
  return {
    ...state,
    difficulty,
  };
}

export function setFinitoPlayerCount(state: FinitoState, nextCount: number): FinitoState {
  const canResize = state.phase === 'rolling' && Object.keys(state.roundRolls).length === 0;
  if (!canResize) {
    return state;
  }
  const playerCount = clampLocalPlayerCount(nextCount, 2, 12);
  if (playerCount === state.playerCount) {
    return state;
  }
  const playerStats = Array.from({ length: playerCount }, (_, idx) => {
    const prev = state.playerStats[idx];
    return prev ?? { sips: 0, culSec: 0, kinitosRolled: 0 };
  });
  return {
    ...state,
    playerCount,
    turnQueue: buildRoundQueue(playerCount, 0),
    activeQueuePosition: 0,
    roundRolls: {},
    duelParticipants: [],
    duelRolls: {},
    loserIndex: null,
    playerStats,
  };
}

function findLowestScorers(
  participants: readonly number[],
  rolls: Readonly<Record<number, TwoDiceRoll>>,
): number[] {
  let lowestScore: number | null = null;
  let losers: number[] = [];

  for (const playerIndex of participants) {
    const roll = rolls[playerIndex];
    if (!roll) {
      continue;
    }
    if (lowestScore === null) {
      lowestScore = roll.score;
      losers = [playerIndex];
      continue;
    }
    const cmp = compareKinitoScores(roll.score, lowestScore);
    if (cmp < 0) {
      lowestScore = roll.score;
      losers = [playerIndex];
    } else if (cmp === 0) {
      losers.push(playerIndex);
    }
  }

  return losers;
}

function resolveAfterQueueComplete(state: FinitoState): FinitoState {
  const isDuel = state.returnPhaseAfterKinito === 'duel' || state.phase === 'duel';
  const participants = isDuel ? state.duelParticipants : state.turnQueue;
  const rolls = isDuel ? state.duelRolls : state.roundRolls;
  const losers = findLowestScorers(participants, rolls);

  if (losers.length === 1) {
    const loserIndex = losers[0]!;
    const playerStats = state.playerStats.map((entry, idx) =>
      idx === loserIndex ? { ...entry, culSec: entry.culSec + 1 } : entry,
    );
    return {
      ...state,
      phase: 'round_over',
      loserIndex,
      playerStats,
    };
  }

  // Égalité : duel de dés récursif entre les perdants ex-aequo.
  return {
    ...state,
    phase: 'duel',
    turnQueue: losers,
    activeQueuePosition: 0,
    duelParticipants: losers,
    duelRolls: {},
    returnPhaseAfterKinito: 'duel',
  };
}

export function rollFinitoTurn(state: FinitoState, rng: Rng = createDefaultRng()): FinitoState {
  if (state.phase !== 'rolling' && state.phase !== 'duel') {
    return state;
  }
  const playerIndex = state.turnQueue[state.activeQueuePosition];
  if (playerIndex === undefined) {
    return state;
  }

  const isDuel = state.phase === 'duel';
  const roll = rollTwoDice(rng);

  // Règle India & Nico : 51 fait boire `playerCount` gorgées à tout le monde, le jeu continue.
  const triggeredFiftyOne =
    (state.difficulty === 'india' || state.difficulty === 'nico') && roll.score === 51;
  // Règle Nico : un Kinito (21 ou 65) peut être distribué à la personne de son choix.
  const triggeredKinito = isKinitoScore(roll.score);
  const needsKinitoDistribution = state.difficulty === 'nico' && triggeredKinito;

  let playerStats = state.playerStats.map((entry, idx) => ({
    sips: triggeredFiftyOne ? entry.sips + state.playerCount : entry.sips,
    culSec: entry.culSec,
    kinitosRolled: idx === playerIndex && triggeredKinito ? entry.kinitosRolled + 1 : entry.kinitosRolled,
  }));

  const roundRolls = isDuel ? state.roundRolls : { ...state.roundRolls, [playerIndex]: roll };
  const duelRolls = isDuel ? { ...state.duelRolls, [playerIndex]: roll } : state.duelRolls;

  const updatedBase: FinitoState = {
    ...state,
    roundRolls,
    duelRolls,
    lastRoll: {
      playerIndex,
      roll,
      isDuel,
      triggeredFiftyOne,
      triggeredKinito,
    },
    collectiveFiftyOneCount: triggeredFiftyOne
      ? state.collectiveFiftyOneCount + 1
      : state.collectiveFiftyOneCount,
    playerStats,
  };

  if (needsKinitoDistribution) {
    return {
      ...updatedBase,
      phase: 'kinito_distribution',
      pendingKinitoFromIndex: playerIndex,
      pendingKinitoScore: roll.score,
      returnPhaseAfterKinito: isDuel ? 'duel' : 'rolling',
    };
  }

  const nextPos = state.activeQueuePosition + 1;
  if (nextPos < state.turnQueue.length) {
    return {
      ...updatedBase,
      activeQueuePosition: nextPos,
    };
  }

  return resolveAfterQueueComplete({
    ...updatedBase,
    returnPhaseAfterKinito: isDuel ? 'duel' : 'rolling',
  });
}

export function distributeFinitoKinito(state: FinitoState, targetPlayerIndex: number): FinitoState {
  if (
    state.phase !== 'kinito_distribution' ||
    state.pendingKinitoFromIndex === null ||
    state.pendingKinitoScore === null
  ) {
    return state;
  }
  if (
    !Number.isInteger(targetPlayerIndex) ||
    targetPlayerIndex < 0 ||
    targetPlayerIndex >= state.playerCount
  ) {
    return state;
  }

  const kinitoEvent: FinitoKinitoEvent = {
    fromPlayerIndex: state.pendingKinitoFromIndex,
    toPlayerIndex: targetPlayerIndex,
    score: state.pendingKinitoScore,
  };

  const playerStats = state.playerStats.map((entry, idx) =>
    idx === targetPlayerIndex ? { ...entry, culSec: entry.culSec + 1 } : entry,
  );

  const resumed: FinitoState = {
    ...state,
    phase: state.returnPhaseAfterKinito,
    pendingKinitoFromIndex: null,
    pendingKinitoScore: null,
    kinitoEvents: [...state.kinitoEvents, kinitoEvent],
    playerStats,
  };

  const nextPos = resumed.activeQueuePosition + 1;
  if (nextPos < resumed.turnQueue.length) {
    return {
      ...resumed,
      activeQueuePosition: nextPos,
    };
  }

  return resolveAfterQueueComplete(resumed);
}

export function nextFinitoRound(state: FinitoState): FinitoState {
  if (state.phase !== 'round_over') {
    return state;
  }
  const starter = state.loserIndex ?? 0;
  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    phase: 'rolling',
    turnQueue: buildRoundQueue(state.playerCount, starter),
    activeQueuePosition: 0,
    roundRolls: {},
    duelParticipants: [],
    duelRolls: {},
    lastRoll: null,
    pendingKinitoFromIndex: null,
    pendingKinitoScore: null,
    returnPhaseAfterKinito: 'rolling',
    loserIndex: null,
  };
}

export function finishFinitoGame(state: FinitoState): FinitoState {
  if (state.phase === 'finished') {
    return state;
  }
  return {
    ...state,
    phase: 'finished',
  };
}
