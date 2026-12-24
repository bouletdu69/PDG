import { describe, expect, it } from 'vitest';
import type { DifficultyLevel } from '../catalog/types.js';
import {
  answerGreenLine,
  createGreenLineState,
  createStandard52Deck,
  dealNextGreenLine,
  getGreenLineAnswers,
  getNextGreenLinePlayer,
  passGreenLineTurn,
  setGreenLinePlayerCount,
  type GreenLineAnswer,
  type GreenLineState,
} from './index.js';

const DECK = createStandard52Deck();
function c(rank: string, suit = 'spades') {
  const card = DECK.find((entry) => entry.rank === rank && entry.suit === suit);
  if (!card) throw new Error(`Carte inconnue : ${rank} ${suit}`);
  return card;
}
// Chaque ligne : 5 cœur, 9 pique, 7 trèfle, roi ; puis 2 cartes centrales.
const LINE = [c('5', 'hearts'), c('9'), c('7', 'clubs'), c('R')];
const CARDS = [...LINE, ...LINE, c('8', 'clubs'), c('A', 'hearts')];
const LINE_RIGHT: GreenLineAnswer[] = ['red', 'higher', 'between', 'spades'];
const LINE_WRONG: GreenLineAnswer[] = ['black', 'lower', 'outside', 'hearts'];
const RIGHT: GreenLineAnswer[] = [...LINE_RIGHT, ...LINE_RIGHT, 'clubs', 'hearts'];
const WRONG: GreenLineAnswer[] = [...LINE_WRONG, ...LINE_WRONG, 'spades', 'spades'];

function game(difficulty: DifficultyLevel, cards = CARDS): GreenLineState {
  const base = createGreenLineState(difficulty, 2);
  return { ...base, boards: base.boards.map(() => ({ cards, revealed: 0 })) };
}

/** Joueur 1 suit `first`, joueur 2 répond toujours juste. */
function playAll(state: GreenLineState, first: GreenLineAnswer[]): GreenLineState {
  let next = state;
  for (let i = 0; i < 10; i += 1) {
    next = passGreenLineTurn(answerGreenLine(next, first[i]!));
    next = answerGreenLine(next, RIGHT[i]!);
    if (i < 9) next = passGreenLineTurn(next);
  }
  return next;
}

describe('Ligne verte', () => {
  it.each([
    ['souka', 10 + 16, 10 + 16],
    ['india', 20 + 20, 20 + 20],
    ['nico', 34 + 8, 34 + 8],
  ] as const)('counts the drink line, the give line and the centre in %s', (level, drunk, given) => {
    const lost = playAll(game(level), WRONG);
    expect(lost.scores[0]).toMatchObject({ drunk, given: 0, shots: level === 'nico' ? 1 : 0 });
    expect(playAll(game(level), RIGHT).scores[0]).toMatchObject({ drunk: 0, given });
  });

  it('plays one card each, then waits for the next player', () => {
    let state = answerGreenLine(game('souka'), 'black');
    expect(state.verdict).toContain('Joueur 1 boit 1 gorgée.');
    expect(getGreenLineAnswers(state)).toEqual([]);
    expect(answerGreenLine(state, 'red')).toBe(state);
    state = passGreenLineTurn(state);
    expect(state.turn).toBe(1);
    expect(state.boards.map((board) => board.revealed)).toEqual([1, 0]);
    expect(passGreenLineTurn(state)).toBe(state);
  });

  it('counts a tie as a miss and asks the suit of the 4th card', () => {
    const cards = [c('5'), c('5', 'hearts'), c('5', 'clubs'), c('A'), ...CARDS.slice(4)];
    const at = (revealed: number) => {
      const base = game('souka', cards);
      return { ...base, boards: base.boards.map((board) => ({ ...board, revealed })) };
    };
    expect(answerGreenLine(at(1), 'higher').lastCorrect).toBe(false);
    expect(answerGreenLine(at(2), 'between').lastCorrect).toBe(false);
    expect(answerGreenLine(at(3), 'spades').lastCorrect).toBe(true);
  });

  it('skips players who are done, then deals again with the same scores', () => {
    const base = game('souka');
    const late = { ...base, boards: [base.boards[0]!, { cards: CARDS, revealed: 10 }] };
    const played = answerGreenLine(late, 'black');
    expect(getNextGreenLinePlayer(played)).toBe(0);
    expect(dealNextGreenLine(played)).toBe(played);
    const done = playAll(base, WRONG);
    expect(getNextGreenLinePlayer(done)).toBeNull();
    const again = dealNextGreenLine(done);
    expect(again.scores).toBe(done.scores);
    expect(again.boards.every((board) => board.revealed === 0)).toBe(true);
  });

  it('lets a player join at any time but leave only before the first card', () => {
    const start = setGreenLinePlayerCount(game('souka'), 3);
    expect(setGreenLinePlayerCount(start, 2).boards).toHaveLength(2);
    const started = answerGreenLine(start, 'red');
    expect(setGreenLinePlayerCount(started, 2)).toBe(started);
    expect(setGreenLinePlayerCount(started, 4).boards[3]?.revealed).toBe(0);
  });
});
