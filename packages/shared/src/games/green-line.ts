import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng } from './dice.js';
import {
  STANDARD_SUITS,
  createStandard52Deck,
  formatTabletopCardLabel,
  shuffleTabletopCards,
  type AutobusAnswer,
  type CardPlayerScore,
  type TabletopCard,
} from './tabletop.js';
import type { Rng } from './types.js';

/**
 * Ligne verte : chacun a sa ligne « boire » (cartes 0 à 3), sa ligne « distribuer » (4 à 7)
 * et ses 2 cartes centrales (8 et 9). À son tour, un joueur annonce une seule carte.
 */
export const GREEN_LINE_CARDS = 10;
export const GREEN_LINE_MIN_PLAYERS = 2;
export const GREEN_LINE_MAX_PLAYERS = 12;

export type GreenLineAnswer = AutobusAnswer | 'low' | 'middle' | 'log';
export type GreenLineZone = 'drink' | 'give' | 'center';

export interface GreenLineBoard {
  readonly cards: readonly TabletopCard[];
  readonly revealed: number;
}

export interface GreenLineState {
  readonly slug: 'ligne-verte';
  readonly difficulty: DifficultyLevel;
  readonly phase: 'playing' | 'finished';
  readonly scores: readonly CardPlayerScore[];
  readonly boards: readonly GreenLineBoard[];
  readonly turn: number;
  /** `result` : la carte du joueur vient d'être retournée, on attend le suivant. */
  readonly step: 'answer' | 'result';
  readonly lastCorrect: boolean | null;
  readonly moveCount: number;
  readonly verdict: string | null;
}

const EMPTY_SCORE: CardPlayerScore = { drunk: 0, given: 0 };
const ANSWERS: readonly (readonly GreenLineAnswer[])[] = [
  ['red', 'black'],
  ['higher', 'lower'],
  ['between', 'outside'],
  ['low', 'middle', 'log'],
  STANDARD_SUITS,
];
const SIPS: Readonly<Partial<Record<DifficultyLevel, readonly number[]>>> = {
  souka: [1, 2, 3, 4, 8],
  india: [2, 4, 6, 8, 10],
};

function dealBoard(rng: Rng): GreenLineBoard {
  const cards = shuffleTabletopCards(createStandard52Deck(), rng).slice(0, GREEN_LINE_CARDS);
  return { cards, revealed: 0 };
}

export function createGreenLineState(
  difficulty: DifficultyLevel,
  playerCount: number,
  rng: Rng = createDefaultRng(),
): GreenLineState {
  const count = Math.max(GREEN_LINE_MIN_PLAYERS, Math.min(GREEN_LINE_MAX_PLAYERS, playerCount));
  return {
    slug: 'ligne-verte',
    difficulty,
    phase: 'playing',
    scores: Array.from({ length: count }, () => EMPTY_SCORE),
    boards: Array.from({ length: count }, () => dealBoard(rng)),
    turn: 0,
    step: 'answer',
    lastCorrect: null,
    moveCount: 0,
    verdict: null,
  };
}

/** On peut toujours ajouter un joueur ; en retirer seulement avant la première annonce. */
export function setGreenLinePlayerCount(
  state: GreenLineState,
  count: number,
  rng: Rng = createDefaultRng(),
): GreenLineState {
  const isShrinking = count < state.scores.length;
  if (
    count < GREEN_LINE_MIN_PLAYERS ||
    count > GREEN_LINE_MAX_PLAYERS ||
    (isShrinking && state.moveCount > 0)
  ) {
    return state;
  }
  return {
    ...state,
    scores: Array.from({ length: count }, (_, i) => state.scores[i] ?? EMPTY_SCORE),
    boards: Array.from({ length: count }, (_, i) => state.boards[i] ?? dealBoard(rng)),
  };
}

export function getGreenLineZone(index: number): GreenLineZone {
  return index < 4 ? 'drink' : index < 8 ? 'give' : 'center';
}

/** Palier d'annonce (0 à 4) d'une carte : 4 paliers par ligne, puis le symbole. */
export function getGreenLineStage(index: number): number {
  return index < 8 ? index % 4 : 4;
}

export function getGreenLineAnswers(state: GreenLineState): readonly GreenLineAnswer[] {
  const board = state.boards[state.turn];
  if (state.phase === 'finished' || state.step !== 'answer' || !board) return [];
  return board.revealed < GREEN_LINE_CARDS
    ? (ANSWERS[getGreenLineStage(board.revealed)] ?? [])
    : [];
}

function isCorrect(board: GreenLineBoard, index: number, answer: GreenLineAnswer): boolean {
  const card = board.cards[index];
  if (!card) return false;
  const lineStart = index - (index % 4);
  const value = card.numericValue;
  const first = board.cards[lineStart]?.numericValue ?? value;
  const second = board.cards[lineStart + 1]?.numericValue ?? value;
  const low = Math.min(first, second);
  const high = Math.max(first, second);
  switch (getGreenLineStage(index)) {
    case 0:
      return card.isRed === (answer === 'red');
    case 1:
      return answer === 'higher' ? value > first : value < first;
    case 2:
      return answer === 'between' ? value > low && value < high : value < low || value > high;
    case 3: {
      const group = card.rank === 'A' || value <= 4 ? 'low' : value <= 9 ? 'middle' : 'log';
      return answer === group;
    }
    default:
      return card.suit === answer;
  }
}

export function answerGreenLine(state: GreenLineState, answer: GreenLineAnswer): GreenLineState {
  const board = state.boards[state.turn];
  if (!board || !getGreenLineAnswers(state).includes(answer)) return state;
  const index = board.revealed;
  const card = board.cards[index];
  if (!card) return state;

  const correct = isCorrect(board, index, answer);
  const zone = getGreenLineZone(index);
  const gives = correct && zone !== 'drink';
  const drinks = !correct && zone !== 'give';
  const stage = getGreenLineStage(index);
  const isShot = state.difficulty === 'nico' && card.rank === 'A';
  const sips = isShot ? 0 : (SIPS[state.difficulty]?.[stage] ?? card.numericValue);
  const alternative = state.difficulty === 'india' && stage === 4 ? ', un shot ou un cul sec' : '';
  const amount = isShot
    ? 'un shot ou un cul sec'
    : `${sips} gorgée${sips > 1 ? 's' : ''}${alternative}`;
  const player = `Joueur ${state.turn + 1}`;
  const effect = gives
    ? `${player} distribue ${amount}.`
    : drinks
      ? `${player} boit ${amount}.`
      : correct
        ? 'personne ne boit.'
        : 'rien à distribuer.';

  return {
    ...state,
    boards: state.boards.map((entry, i) =>
      i === state.turn ? { ...entry, revealed: index + 1 } : entry,
    ),
    scores: state.scores.map((score, i) =>
      i !== state.turn
        ? score
        : {
            ...score,
            drunk: score.drunk + (drinks ? sips : 0),
            given: score.given + (gives ? sips : 0),
            shots: (score.shots ?? 0) + (drinks && isShot ? 1 : 0),
          },
    ),
    step: 'result',
    lastCorrect: correct,
    moveCount: state.moveCount + 1,
    verdict: `${formatTabletopCardLabel(card)} : ${correct ? 'bien vu' : 'raté'}, ${effect}`,
  };
}

/** Prochain joueur qui n'a pas fini sa ligne, ou `null` quand tout le monde a terminé. */
export function getNextGreenLinePlayer(state: GreenLineState): number | null {
  const count = state.boards.length;
  for (let offset = 1; offset <= count; offset += 1) {
    const player = (state.turn + offset) % count;
    if ((state.boards[player]?.revealed ?? 0) < GREEN_LINE_CARDS) return player;
  }
  return null;
}

export function passGreenLineTurn(state: GreenLineState): GreenLineState {
  const next = getNextGreenLinePlayer(state);
  if (state.phase === 'finished' || state.step !== 'result' || next === null) return state;
  return {
    ...state,
    turn: next,
    step: 'answer',
    lastCorrect: null,
    moveCount: state.moveCount + 1,
    verdict: null,
  };
}

/** Tout le monde a fini : nouvelles cartes, les gorgées continuent de s'additionner. */
export function dealNextGreenLine(
  state: GreenLineState,
  rng: Rng = createDefaultRng(),
): GreenLineState {
  if (state.phase === 'finished' || getNextGreenLinePlayer(state) !== null) return state;
  return {
    ...createGreenLineState(state.difficulty, state.scores.length, rng),
    scores: state.scores,
    turn: (state.turn + 1) % state.scores.length,
    moveCount: state.moveCount + 1,
  };
}
