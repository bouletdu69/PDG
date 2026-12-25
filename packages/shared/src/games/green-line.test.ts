import { describe, expect, it } from 'vitest';
import type { DifficultyLevel } from '../catalog/types.js';
import {
  answerGreenLine,
  createGreenLineState,
  createStandard52Deck,
  getGreenLineAnswers,
  isGreenLineTurnOver,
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
  return { ...createGreenLineState(difficulty, 2), cards };
}
const playAll = (state: GreenLineState, answers: GreenLineAnswer[]) =>
  answers.reduce(answerGreenLine, state);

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

  it('keeps the same player for all 10 cards, then deals new ones to the next', () => {
    let state = answerGreenLine(game('souka'), 'black');
    expect(state.verdict).toContain('Joueur 1 boit 1 gorgée.');
    expect(state).toMatchObject({ turn: 0, revealed: 1 });
    expect(passGreenLineTurn(state)).toBe(state);
    state = playAll(state, WRONG.slice(1));
    expect(isGreenLineTurnOver(state)).toBe(true);
    expect(getGreenLineAnswers(state)).toEqual([]);
    expect(answerGreenLine(state, 'red')).toBe(state);
    const next = passGreenLineTurn(state);
    expect(next).toMatchObject({ turn: 1, revealed: 0, verdict: null });
    expect(next.cards).toHaveLength(10);
    expect(next.cards).not.toEqual(state.cards);
    expect(next.scores).toBe(state.scores);
    expect(passGreenLineTurn({ ...next, revealed: 10 }).turn).toBe(0);
  });

  it('counts a tie as a miss and asks the suit of the 4th card', () => {
    const cards = [c('5'), c('5', 'hearts'), c('5', 'clubs'), c('A'), ...CARDS.slice(4)];
    const at = (revealed: number) => ({ ...game('souka', cards), revealed });
    expect(answerGreenLine(at(1), 'higher').lastCorrect).toBe(false);
    expect(answerGreenLine(at(2), 'between').lastCorrect).toBe(false);
    expect(answerGreenLine(at(3), 'spades').lastCorrect).toBe(true);
  });

  it('lets a player join at any time but leave only before the first card', () => {
    const start = setGreenLinePlayerCount(game('souka'), 3);
    expect(setGreenLinePlayerCount(start, 2).scores).toHaveLength(2);
    const started = answerGreenLine(start, 'red');
    expect(setGreenLinePlayerCount(started, 2)).toBe(started);
    expect(setGreenLinePlayerCount(started, 4).scores).toHaveLength(4);
  });
});
