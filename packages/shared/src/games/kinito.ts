import type { DifficultyLevel } from '../catalog/types.js';
import {
  ALL_KINITO_SCORES_ORDERED,
  compareKinitoScores,
  createDefaultRng,
  getKinitoSipPenalty,
  isKinitoScore,
  isValidKinitoScore,
  rollTwoDice,
  type KinitoSipPenalty,
  type TwoDiceRoll,
} from './dice.js';
import { clampLocalPlayerCount, type Rng } from './types.js';

export type KinitoPhase = 'ready' | 'secret_roll' | 'announced' | 'revealed' | 'finished';

export interface KinitoPlayerStats {
  readonly sips: number;
  readonly culSec: number;
}

export interface KinitoResolution {
  readonly kind: 'honest' | 'bluff' | 'faute' | 'conceded';
  readonly actualRoll: TwoDiceRoll;
  readonly announcedScore: number;
  readonly previousAnnouncement: number | null;
  readonly announcerIndex: number;
  readonly receiverIndex: number;
  readonly loserIndex: number;
  readonly penalty: KinitoSipPenalty;
}

export interface KinitoState {
  readonly difficulty: DifficultyLevel;
  readonly playerCount: number;
  readonly roundNumber: number;
  readonly phase: KinitoPhase;
  readonly announcerIndex: number;
  readonly receiverIndex: number;
  readonly previousAnnouncement: number | null;
  readonly currentRoll: TwoDiceRoll | null;
  readonly announcedScore: number | null;
  readonly lastResolution: KinitoResolution | null;
  readonly playerStats: readonly KinitoPlayerStats[];
}

export interface CreateKinitoOptions {
  readonly playerCount?: number;
  readonly difficulty?: DifficultyLevel;
}

function createInitialStats(playerCount: number): KinitoPlayerStats[] {
  return Array.from({ length: playerCount }, () => ({ sips: 0, culSec: 0 }));
}

function applyPenalty(
  stats: readonly KinitoPlayerStats[],
  loserIndex: number,
  penalty: KinitoSipPenalty,
): KinitoPlayerStats[] {
  return stats.map((entry, idx) => {
    if (idx !== loserIndex) {
      return entry;
    }
    if (penalty.kind === 'cul_sec') {
      return { ...entry, culSec: entry.culSec + 1 };
    }
    return { ...entry, sips: entry.sips + penalty.count };
  });
}

function getNextSeat(index: number, playerCount: number): number {
  return (index + 1) % playerCount;
}

export function createKinitoState(options: CreateKinitoOptions = {}): KinitoState {
  const playerCount = clampLocalPlayerCount(options.playerCount ?? 3, 2, 12);
  return {
    difficulty: options.difficulty ?? 'unique',
    playerCount,
    roundNumber: 1,
    phase: 'ready',
    announcerIndex: 0,
    receiverIndex: getNextSeat(0, playerCount),
    previousAnnouncement: null,
    currentRoll: null,
    announcedScore: null,
    lastResolution: null,
    playerStats: createInitialStats(playerCount),
  };
}

export function setKinitoPlayerCount(state: KinitoState, nextCount: number): KinitoState {
  if (state.phase !== 'ready' && state.phase !== 'revealed') {
    return state;
  }
  const playerCount = clampLocalPlayerCount(nextCount, 2, 12);
  if (playerCount === state.playerCount) {
    return state;
  }
  const announcerIndex = state.announcerIndex % playerCount;
  const stats = Array.from({ length: playerCount }, (_, idx) => {
    const prev = state.playerStats[idx];
    return prev ?? { sips: 0, culSec: 0 };
  });
  return {
    ...state,
    playerCount,
    announcerIndex,
    receiverIndex: getNextSeat(announcerIndex, playerCount),
    playerStats: stats,
  };
}

/**
 * Scores valides pouvant être annoncés sans faute de jeu.
 * Après avoir cru une annonce précédente, il faut faire strictement plus haut (ou Kinito).
 */
export function getLegalKinitoAnnouncements(previousAnnouncement: number | null): readonly number[] {
  if (previousAnnouncement === null || !isValidKinitoScore(previousAnnouncement)) {
    return ALL_KINITO_SCORES_ORDERED;
  }
  return ALL_KINITO_SCORES_ORDERED.filter(
    (score) =>
      compareKinitoScores(score, previousAnnouncement) > 0 ||
      (isKinitoScore(previousAnnouncement) && isKinitoScore(score)),
  );
}

export function rollKinitoCup(state: KinitoState, rng: Rng = createDefaultRng()): KinitoState {
  if (state.phase !== 'ready') {
    return state;
  }
  const roll = rollTwoDice(rng);
  return {
    ...state,
    phase: 'secret_roll',
    currentRoll: roll,
    announcedScore: null,
    lastResolution: null,
  };
}

export function announceKinito(state: KinitoState, announcedScore: number): KinitoState {
  if (state.phase !== 'secret_roll' || !state.currentRoll || !isValidKinitoScore(announcedScore)) {
    return state;
  }

  // Faute de jeu : annoncer un score strictement inférieur à l'annonce précédente reçue.
  if (
    state.previousAnnouncement !== null &&
    compareKinitoScores(announcedScore, state.previousAnnouncement) < 0
  ) {
    const penalty: KinitoSipPenalty = { kind: 'cul_sec', reason: 'faute' };
    return {
      ...state,
      phase: 'revealed',
      announcedScore,
      lastResolution: {
        kind: 'faute',
        actualRoll: state.currentRoll,
        announcedScore,
        previousAnnouncement: state.previousAnnouncement,
        announcerIndex: state.announcerIndex,
        receiverIndex: state.receiverIndex,
        loserIndex: state.announcerIndex,
        penalty,
      },
      playerStats: applyPenalty(state.playerStats, state.announcerIndex, penalty),
    };
  }

  if (
    state.previousAnnouncement !== null &&
    compareKinitoScores(announcedScore, state.previousAnnouncement) === 0 &&
    !isKinitoScore(announcedScore)
  ) {
    const penalty: KinitoSipPenalty = { kind: 'cul_sec', reason: 'faute' };
    return {
      ...state,
      phase: 'revealed',
      announcedScore,
      lastResolution: {
        kind: 'faute',
        actualRoll: state.currentRoll,
        announcedScore,
        previousAnnouncement: state.previousAnnouncement,
        announcerIndex: state.announcerIndex,
        receiverIndex: state.receiverIndex,
        loserIndex: state.announcerIndex,
        penalty,
      },
      playerStats: applyPenalty(state.playerStats, state.announcerIndex, penalty),
    };
  }

  return {
    ...state,
    phase: 'announced',
    announcedScore,
  };
}

/**
 * Le joueur suivant croit l'annonce et récupère le gobelet pour faire strictement plus haut.
 */
export function believeKinito(state: KinitoState, rng: Rng = createDefaultRng()): KinitoState {
  if (state.phase !== 'announced' || state.announcedScore === null) {
    return state;
  }
  const nextAnnouncer = state.receiverIndex;
  const nextReceiver = getNextSeat(nextAnnouncer, state.playerCount);
  const roll = rollTwoDice(rng);
  return {
    ...state,
    phase: 'secret_roll',
    announcerIndex: nextAnnouncer,
    receiverIndex: nextReceiver,
    previousAnnouncement: state.announcedScore,
    currentRoll: roll,
    announcedScore: null,
  };
}

/**
 * Le joueur suivant ne croit pas l'annonce : on soulève le gobelet.
 */
export function challengeKinito(state: KinitoState): KinitoState {
  if (state.phase !== 'announced' || !state.currentRoll || state.announcedScore === null) {
    return state;
  }
  const isTrue = compareKinitoScores(state.currentRoll.score, state.announcedScore) >= 0;
  const loserIndex = isTrue ? state.receiverIndex : state.announcerIndex;
  const penalty = getKinitoSipPenalty(state.announcedScore);
  return {
    ...state,
    phase: 'revealed',
    lastResolution: {
      kind: isTrue ? 'honest' : 'bluff',
      actualRoll: state.currentRoll,
      announcedScore: state.announcedScore,
      previousAnnouncement: state.previousAnnouncement,
      announcerIndex: state.announcerIndex,
      receiverIndex: state.receiverIndex,
      loserIndex,
      penalty,
    },
    playerStats: applyPenalty(state.playerStats, loserIndex, penalty),
  };
}

/**
 * Permet d'accepter un Kinito annoncé (21 ou 65) sans tenter de le relancer : cul sec direct.
 */
export function concedeKinito(state: KinitoState): KinitoState {
  if (
    state.phase !== 'announced' ||
    !state.currentRoll ||
    state.announcedScore === null ||
    !isKinitoScore(state.announcedScore)
  ) {
    return state;
  }
  const penalty: KinitoSipPenalty = { kind: 'cul_sec', reason: 'kinito' };
  return {
    ...state,
    phase: 'revealed',
    lastResolution: {
      kind: 'conceded',
      actualRoll: state.currentRoll,
      announcedScore: state.announcedScore,
      previousAnnouncement: state.previousAnnouncement,
      announcerIndex: state.announcerIndex,
      receiverIndex: state.receiverIndex,
      loserIndex: state.receiverIndex,
      penalty,
    },
    playerStats: applyPenalty(state.playerStats, state.receiverIndex, penalty),
  };
}

export function nextKinitoRound(state: KinitoState): KinitoState {
  if (state.phase !== 'revealed') {
    return state;
  }
  const nextStarter = state.lastResolution ? state.lastResolution.loserIndex : state.announcerIndex;
  return {
    ...state,
    roundNumber: state.roundNumber + 1,
    phase: 'ready',
    announcerIndex: nextStarter,
    receiverIndex: getNextSeat(nextStarter, state.playerCount),
    previousAnnouncement: null,
    currentRoll: null,
    announcedScore: null,
    lastResolution: null,
  };
}

export function finishKinitoGame(state: KinitoState): KinitoState {
  if (state.phase === 'finished') {
    return state;
  }
  return {
    ...state,
    phase: 'finished',
  };
}
