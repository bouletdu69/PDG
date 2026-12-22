import type { DifficultyLevel } from '../catalog/types.js';
import { clampLocalPlayerCount } from './types.js';

export type WizzDifficulty = Extract<DifficultyLevel, 'souka' | 'india' | 'nico'>;

export type WizzDirection = 'cw' | 'ccw';

export type WizzFaultKind = 'animal' | 'wazz_or_slow' | 'wizz' | 'generic';

export type WizzPenalty =
  | { readonly kind: 'sips'; readonly count: number; readonly label: string }
  | { readonly kind: 'cul_sec'; readonly label: string };

export interface WizzPlayerStats {
  readonly faults: number;
  readonly sips: number;
  readonly culSec: number;
}

export interface WizzPenaltyEvent {
  readonly playerIndex: number;
  readonly faultKind: WizzFaultKind;
  readonly penalty: WizzPenalty;
}

export interface WizzActionLogEntry {
  readonly turnNumber: number;
  readonly actorIndex: number;
  readonly action: 'wizz' | 'wazz' | 'wouzz' | 'animal' | 'fault';
  readonly targetIndex?: number;
  readonly animal?: string;
  readonly duplicateAnimal?: boolean;
  readonly penalty?: WizzPenalty;
}

export interface WizzState {
  readonly difficulty: WizzDifficulty;
  readonly playerCount: number;
  readonly roundNumber: number;
  readonly turnCount: number;
  readonly currentPlayerIndex: number;
  readonly direction: WizzDirection;
  readonly awaitingAnimalForIndex: number | null;
  readonly citedAnimals: readonly string[];
  readonly duplicateAnimalWarning: string | null;
  readonly lastPenaltyEvent: WizzPenaltyEvent | null;
  readonly history: readonly WizzActionLogEntry[];
  readonly playerStats: readonly WizzPlayerStats[];
  readonly phase: 'playing' | 'finished';
}

export interface CreateWizzOptions {
  readonly playerCount?: number;
  readonly difficulty?: DifficultyLevel;
}

const WIZZ_HISTORY_LIMIT = 12;

export function normalizeWizzDifficulty(level?: DifficultyLevel): WizzDifficulty {
  if (level === 'souka' || level === 'india' || level === 'nico') {
    return level;
  }
  return 'india';
}

export function normalizeAnimalName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getWizzPenalty(
  difficulty: WizzDifficulty,
  faultKind: WizzFaultKind,
): WizzPenalty {
  if (difficulty === 'souka') {
    return { kind: 'sips', count: 3, label: '3 gorgées' };
  }
  if (difficulty === 'nico') {
    return { kind: 'cul_sec', label: 'Cul sec !' };
  }
  switch (faultKind) {
    case 'animal':
      return { kind: 'sips', count: 5, label: '5 gorgées' };
    case 'wizz':
      return { kind: 'sips', count: 10, label: '10 gorgées' };
    case 'wazz_or_slow':
    case 'generic':
    default:
      return { kind: 'sips', count: 8, label: '8 gorgées' };
  }
}

function advanceIndex(index: number, playerCount: number, direction: WizzDirection): number {
  const step = direction === 'cw' ? 1 : -1;
  return (index + step + playerCount) % playerCount;
}

function appendHistory(
  history: readonly WizzActionLogEntry[],
  entry: WizzActionLogEntry,
): WizzActionLogEntry[] {
  const next = [entry, ...history];
  return next.length > WIZZ_HISTORY_LIMIT ? next.slice(0, WIZZ_HISTORY_LIMIT) : next;
}

function createInitialStats(playerCount: number): WizzPlayerStats[] {
  return Array.from({ length: playerCount }, () => ({
    faults: 0,
    sips: 0,
    culSec: 0,
  }));
}

export function createWizzState(options: CreateWizzOptions = {}): WizzState {
  const playerCount = clampLocalPlayerCount(options.playerCount ?? 4, 3, 20);
  return {
    difficulty: normalizeWizzDifficulty(options.difficulty),
    playerCount,
    roundNumber: 1,
    turnCount: 0,
    currentPlayerIndex: 0,
    direction: 'cw',
    awaitingAnimalForIndex: null,
    citedAnimals: [],
    duplicateAnimalWarning: null,
    lastPenaltyEvent: null,
    history: [],
    playerStats: createInitialStats(playerCount),
    phase: 'playing',
  };
}

export function isWizzFirstTurn(state: WizzState): boolean {
  return state.turnCount === 0;
}

export function setWizzDifficulty(state: WizzState, level: DifficultyLevel): WizzState {
  if (state.phase === 'finished') {
    return state;
  }
  const difficulty = normalizeWizzDifficulty(level);
  if (difficulty === state.difficulty) {
    return state;
  }
  return {
    ...state,
    difficulty,
  };
}

export function setWizzPlayerCount(state: WizzState, nextCount: number): WizzState {
  if (state.phase === 'finished') {
    return state;
  }
  const playerCount = clampLocalPlayerCount(nextCount, 3, 20);
  if (playerCount === state.playerCount) {
    return state;
  }
  const playerStats = Array.from({ length: playerCount }, (_, idx) => {
    return state.playerStats[idx] ?? { faults: 0, sips: 0, culSec: 0 };
  });
  return {
    ...state,
    playerCount,
    currentPlayerIndex: state.currentPlayerIndex % playerCount,
    awaitingAnimalForIndex:
      state.awaitingAnimalForIndex !== null && state.awaitingAnimalForIndex < playerCount
        ? state.awaitingAnimalForIndex
        : null,
    playerStats,
  };
}

export function playWizz(state: WizzState): WizzState {
  if (state.phase !== 'playing') {
    return state;
  }
  const actorIndex = state.currentPlayerIndex;
  const nextTurn = state.turnCount + 1;
  const nextPlayer = advanceIndex(actorIndex, state.playerCount, state.direction);
  return {
    ...state,
    turnCount: nextTurn,
    currentPlayerIndex: nextPlayer,
    awaitingAnimalForIndex: null,
    duplicateAnimalWarning: null,
    lastPenaltyEvent: null,
    history: appendHistory(state.history, {
      turnNumber: nextTurn,
      actorIndex,
      action: 'wizz',
      targetIndex: nextPlayer,
    }),
  };
}

export function playWazz(state: WizzState): WizzState {
  if (state.phase !== 'playing' || state.turnCount === 0) {
    return state;
  }
  const actorIndex = state.currentPlayerIndex;
  const nextTurn = state.turnCount + 1;
  const nextDirection: WizzDirection = state.direction === 'cw' ? 'ccw' : 'cw';
  const nextPlayer = advanceIndex(actorIndex, state.playerCount, nextDirection);
  return {
    ...state,
    turnCount: nextTurn,
    direction: nextDirection,
    currentPlayerIndex: nextPlayer,
    awaitingAnimalForIndex: null,
    duplicateAnimalWarning: null,
    lastPenaltyEvent: null,
    history: appendHistory(state.history, {
      turnNumber: nextTurn,
      actorIndex,
      action: 'wazz',
      targetIndex: nextPlayer,
    }),
  };
}

export function playWouzz(state: WizzState, targetPlayerIndex: number): WizzState {
  if (state.phase !== 'playing' || state.turnCount === 0) {
    return state;
  }
  if (
    !Number.isInteger(targetPlayerIndex) ||
    targetPlayerIndex < 0 ||
    targetPlayerIndex >= state.playerCount ||
    targetPlayerIndex === state.currentPlayerIndex
  ) {
    return state;
  }
  const actorIndex = state.currentPlayerIndex;
  const nextTurn = state.turnCount + 1;
  return {
    ...state,
    turnCount: nextTurn,
    currentPlayerIndex: targetPlayerIndex,
    awaitingAnimalForIndex: targetPlayerIndex,
    duplicateAnimalWarning: null,
    lastPenaltyEvent: null,
    history: appendHistory(state.history, {
      turnNumber: nextTurn,
      actorIndex,
      action: 'wouzz',
      targetIndex: targetPlayerIndex,
    }),
  };
}

/**
 * Enregistre un animal cité après un Wouzz (ou manuellement).
 * Un doublon est signalé de manière non bloquante pour ne jamais interrompre la partie.
 */
export function recordWizzAnimal(state: WizzState, rawAnimal: string): WizzState {
  if (state.phase !== 'playing') {
    return state;
  }
  const trimmed = rawAnimal.trim();
  const normalized = normalizeAnimalName(trimmed);
  if (normalized.length === 0) {
    return state;
  }
  const actorIndex = state.awaitingAnimalForIndex ?? state.currentPlayerIndex;
  const isDuplicate = state.citedAnimals.some(
    (existing) => normalizeAnimalName(existing) === normalized,
  );
  const citedAnimals = isDuplicate ? state.citedAnimals : [...state.citedAnimals, trimmed];

  return {
    ...state,
    awaitingAnimalForIndex: null,
    citedAnimals,
    duplicateAnimalWarning: isDuplicate ? `« ${trimmed} » déjà cité !` : null,
    history: appendHistory(state.history, {
      turnNumber: state.turnCount,
      actorIndex,
      action: 'animal',
      animal: trimmed,
      duplicateAnimal: isDuplicate,
    }),
  };
}

export function recordWizzFault(
  state: WizzState,
  faultKind: WizzFaultKind,
  playerIndex?: number,
): WizzState {
  if (state.phase !== 'playing') {
    return state;
  }
  const targetIndex =
    playerIndex !== undefined &&
    Number.isInteger(playerIndex) &&
    playerIndex >= 0 &&
    playerIndex < state.playerCount
      ? playerIndex
      : state.currentPlayerIndex;
  const penalty = getWizzPenalty(state.difficulty, faultKind);

  const playerStats = state.playerStats.map((entry, idx) =>
    idx === targetIndex
      ? {
          faults: entry.faults + 1,
          sips: penalty.kind === 'sips' ? entry.sips + penalty.count : entry.sips,
          culSec: penalty.kind === 'cul_sec' ? entry.culSec + 1 : entry.culSec,
        }
      : entry,
  );

  return {
    ...state,
    awaitingAnimalForIndex: null,
    lastPenaltyEvent: {
      playerIndex: targetIndex,
      faultKind,
      penalty,
    },
    playerStats,
    history: appendHistory(state.history, {
      turnNumber: state.turnCount,
      actorIndex: targetIndex,
      action: 'fault',
      penalty,
    }),
  };
}

export function clearWizzAnimals(state: WizzState): WizzState {
  if (state.phase !== 'playing') {
    return state;
  }
  return {
    ...state,
    citedAnimals: [],
    duplicateAnimalWarning: null,
  };
}

export function resetWizzRound(state: WizzState): WizzState {
  if (state.phase !== 'playing') {
    return state;
  }
  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    turnCount: 0,
    direction: 'cw',
    awaitingAnimalForIndex: null,
    citedAnimals: [],
    duplicateAnimalWarning: null,
    lastPenaltyEvent: null,
  };
}

export function finishWizzGame(state: WizzState): WizzState {
  if (state.phase === 'finished') {
    return state;
  }
  return {
    ...state,
    phase: 'finished',
  };
}
