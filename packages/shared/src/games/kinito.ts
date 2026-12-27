import type { DifficultyLevel } from '../catalog/types.js';
import {
  ALL_KINITO_SCORES_ORDERED,
  compareKinitoScores,
  createDefaultRng,
  getKinitoSipPenalty,
  isKinitoScore,
  isValidKinitoScore,
  normalizeKinitoScore,
  rollDie,
  rollTwoDice,
  type KinitoSipPenalty,
  type TwoDiceRoll,
} from './dice.js';
import { clampLocalPlayerCount, type DieValue, type Rng } from './types.js';

export type KinitoPhase =
  | 'ready'
  | 'secret_roll'
  | 'announced'
  | 'revealed'
  | 'reversal'
  | 'finished';

/** Le 51 se montre toujours : il change le sens et ne s'annonce donc jamais. */
export const KINITO_REVERSAL_SCORE = 51;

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
  /** Sens de jeu ; absent des parties sauvegardées avant la règle du 51. */
  readonly direction?: 1 | -1;
  /** Dé posé à la vue de tous pour tenter un Kinito ; l'autre a été relancé à l'aveugle. */
  readonly isolatedDie?: DieValue | null;
  /** Kinito tenté à l'aveugle : les deux dés relancés sans que personne ne les voie. */
  readonly blindKinito?: boolean;
  /** Le joueur a regardé ses dés ; gardé dans l'état pour qu'un 51 vu reste dû après un rechargement. */
  readonly hasPeeked?: boolean;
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

function getNextSeat(index: number, playerCount: number, direction: 1 | -1 = 1): number {
  return (index + direction + playerCount) % playerCount;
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
    receiverIndex: getNextSeat(announcerIndex, playerCount, state.direction),
    playerStats: stats,
  };
}

/**
 * Scores valides pouvant être annoncés sans faute de jeu.
 * Après avoir cru une annonce précédente, il faut faire mieux ou égal.
 */
export function getLegalKinitoAnnouncements(previousAnnouncement: number | null): readonly number[] {
  if (previousAnnouncement === null || !isValidKinitoScore(previousAnnouncement)) {
    return ALL_KINITO_SCORES_ORDERED.filter((score) => score !== KINITO_REVERSAL_SCORE);
  }
  return ALL_KINITO_SCORES_ORDERED.filter(
    (score) =>
      score !== KINITO_REVERSAL_SCORE && compareKinitoScores(score, previousAnnouncement) >= 0,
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
    isolatedDie: null,
    hasPeeked: false,
    blindKinito: false,
  };
}

export function peekKinitoRoll(state: KinitoState): KinitoState {
  return state.phase === 'secret_roll' && !state.hasPeeked ? { ...state, hasPeeked: true } : state;
}

export function mustShowKinitoRoll(state: KinitoState): boolean {
  return state.phase === 'secret_roll' && state.currentRoll?.score === KINITO_REVERSAL_SCORE;
}

/** 51 : dés montrés à tous, le sens change et le joueur d'avant repartira de zéro. */
export function showKinitoReversal(state: KinitoState): KinitoState {
  return mustShowKinitoRoll(state) ? reverseKinito(state) : state;
}

function reverseKinito(state: KinitoState): KinitoState {
  const direction = state.direction === -1 ? 1 : -1;
  return {
    ...state,
    phase: 'reversal',
    direction,
    receiverIndex: getNextSeat(state.announcerIndex, state.playerCount, direction),
    previousAnnouncement: null,
    announcedScore: null,
  };
}

export function continueAfterKinitoReversal(state: KinitoState): KinitoState {
  if (state.phase !== 'reversal') {
    return state;
  }
  return {
    ...state,
    phase: 'ready',
    announcerIndex: state.receiverIndex,
    receiverIndex: getNextSeat(state.receiverIndex, state.playerCount, state.direction),
    currentRoll: null,
    isolatedDie: null,
    blindKinito: false,
  };
}

/** Kinito visé en gardant ce dé : 21 avec un 1 ou un 2, 65 avec un 5 ou un 6. */
export function getKinitoTargetForDie(die: DieValue): 21 | 65 | null {
  if (die === 1 || die === 2) return 21;
  if (die === 5 || die === 6) return 65;
  return null;
}

/** Isole un dé, relance l'autre sans le regarder et annonce le Kinito correspondant. */
export function attemptKinito(
  state: KinitoState,
  keptDie: DieValue,
  rng: Rng = createDefaultRng(),
): KinitoState {
  const roll = state.currentRoll;
  const target = getKinitoTargetForDie(keptDie);
  if (
    state.phase !== 'secret_roll' ||
    !roll ||
    target === null ||
    mustShowKinitoRoll(state) ||
    (roll.die1 !== keptDie && roll.die2 !== keptDie)
  ) {
    return state;
  }
  const blindDie = rollDie(rng);
  return {
    ...state,
    phase: 'announced',
    currentRoll: {
      die1: keptDie,
      die2: blindDie,
      score: normalizeKinitoScore(keptDie, blindDie),
    },
    announcedScore: target,
    isolatedDie: keptDie,
    blindKinito: false,
  };
}

/** Relance les deux dés sans les regarder : l'annonce est obligatoirement un Kinito (21 ou 65). */
export function attemptBlindKinito(
  state: KinitoState,
  rng: Rng = createDefaultRng(),
): KinitoState {
  // Un 51 pas encore regardé ne bloque pas : le refuser ici trahirait les dés.
  if (
    (state.phase !== 'ready' && state.phase !== 'secret_roll') ||
    (state.hasPeeked && mustShowKinitoRoll(state))
  ) {
    return state;
  }
  return {
    ...state,
    phase: 'announced',
    currentRoll: rollTwoDice(rng),
    announcedScore: 21,
    lastResolution: null,
    isolatedDie: null,
    blindKinito: true,
  };
}

/** Kinito tenté sans connaître le résultat, avec un dé gardé ou à l'aveugle. */
export function isKinitoAttempt(state: KinitoState): boolean {
  return Boolean(state.isolatedDie) || state.blindKinito === true;
}

export function announceKinito(state: KinitoState, announcedScore: number): KinitoState {
  if (
    state.phase !== 'secret_roll' ||
    !state.currentRoll ||
    !isValidKinitoScore(announcedScore) ||
    announcedScore === KINITO_REVERSAL_SCORE ||
    mustShowKinitoRoll(state)
  ) {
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

  return {
    ...state,
    phase: 'announced',
    announcedScore,
  };
}

/**
 * Le joueur suivant croit l'annonce et récupère le gobelet pour faire mieux ou égal.
 */
export function believeKinito(state: KinitoState, rng: Rng = createDefaultRng()): KinitoState {
  if (state.phase !== 'announced' || state.announcedScore === null) {
    return state;
  }
  const nextAnnouncer = state.receiverIndex;
  const nextReceiver = getNextSeat(nextAnnouncer, state.playerCount, state.direction);
  const roll = rollTwoDice(rng);
  return {
    ...state,
    phase: 'secret_roll',
    announcerIndex: nextAnnouncer,
    receiverIndex: nextReceiver,
    previousAnnouncement: state.announcedScore,
    currentRoll: roll,
    announcedScore: null,
    isolatedDie: null,
    hasPeeked: false,
    blindKinito: false,
  };
}

/**
 * Le joueur suivant ne croit pas l'annonce : on soulève le gobelet.
 */
export function challengeKinito(state: KinitoState): KinitoState {
  if (state.phase !== 'announced' || !state.currentRoll || state.announcedScore === null) {
    return state;
  }
  // Kinito tenté qui tombe sur 51 : il s'annule, tout le monde boit 1 gorgée et le sens change.
  if (isKinitoAttempt(state) && state.currentRoll.score === KINITO_REVERSAL_SCORE) {
    return {
      ...reverseKinito(state),
      playerStats: state.playerStats.map((entry) => ({ ...entry, sips: entry.sips + 1 })),
    };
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
    receiverIndex: getNextSeat(nextStarter, state.playerCount, state.direction),
    previousAnnouncement: null,
    currentRoll: null,
    announcedScore: null,
    lastResolution: null,
    isolatedDie: null,
    blindKinito: false,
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
