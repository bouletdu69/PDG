import { describe, expect, it } from 'vitest';
import {
  canPlayRatoCards,
  createRatoState,
  createTarot78Deck,
  getRatoChooser,
  getRatoPot,
  nextRatoRound,
  pickRatoTieWinner,
  playRatoCards,
  setRatoPlayerCount,
  type RatoState,
  type TabletopCard,
} from './index.js';

const DECK = createTarot78Deck();
function c(rank: string, suit = 'spades'): TabletopCard {
  const card = DECK.find((entry) => entry.rank === rank && entry.suit === suit);
  if (!card) throw new Error(`Carte inconnue : ${rank} ${suit}`);
  return card;
}
const ids = (...cards: TabletopCard[]) => cards.map((card) => card.id);

const ANA = [c('7'), c('4'), c('R')];
const BOB = [c('10', 'hearts'), c('1', 'hearts'), c('D', 'hearts')];

function game(trump: string): RatoState {
  const base = createRatoState(2);
  const held = new Set(ids(...ANA, ...BOB));
  const suits = DECK.filter((card) => card.suit !== 'trump' && card.suit !== 'excuse');
  return {
    ...base,
    hands: [ANA, BOB],
    drawPile: suits.filter((card) => !held.has(card.id)),
    trumps: [c(trump, 'trump')],
    trumpPile: DECK.filter((card) => card.suit === 'trump' && card.rank !== trump),
  };
}

describe('Le rato', () => {
  it('deals 3 cards each, without trumps or the excuse, and turns one trump', () => {
    const state = createRatoState(10);
    expect(state.hands.every((hand) => hand.length === 3)).toBe(true);
    const suits = [...state.hands.flat(), ...state.drawPile].map((card) => card.suit);
    expect(suits).toHaveLength(56);
    expect(suits.some((suit) => suit === 'trump' || suit === 'excuse')).toBe(false);
    expect(state.trumps[0]?.suit).toBe('trump');
    expect(state.trumpPile).toHaveLength(20);
  });

  it('refuses a sum above the trump, then lets the closest player give', () => {
    let state = game('12');
    expect(canPlayRatoCards(state, ids(c('R')))).toBe(false);
    expect(canPlayRatoCards(state, ids(c('10', 'hearts')))).toBe(false);
    state = playRatoCards(state, ids(c('7'), c('4')));
    expect(getRatoChooser(state)).toBe(1);
    state = playRatoCards(state, ids(c('10', 'hearts')));
    expect(state).toMatchObject({ step: 'reveal', winner: 0 });
    expect(state.verdict).toContain('Joueur 1 gagne avec 11 et distribue 12 gorgées');
    expect(state.scores[0]?.given).toBe(12);

    const next = nextRatoRound(state);
    expect(next.hands.every((hand) => hand.length === 3)).toBe(true);
    expect(next.hands[0]?.[0]?.id).toBe(c('R').id);
    expect(next.trumps).toHaveLength(1);
    const all = [...next.hands.flat(), ...next.drawPile, ...next.discardPile];
    expect(new Set(all.map((card) => card.id)).size).toBe(56);
  });

  it('adds a trump when nobody plays, keeping the same hands', () => {
    const start = game('3');
    const state = playRatoCards(playRatoCards(start, []), []);
    expect(state.step).toBe('choose');
    expect(state.trumps).toHaveLength(2);
    expect(getRatoPot(state)).toBe(3 + state.trumps[1]!.numericValue);
    expect(state.hands).toEqual(start.hands);
    expect(getRatoChooser(state)).toBe(0);
  });

  it('never puts the same trump on the table twice', () => {
    let state: RatoState = { ...game('3'), trumpPile: [] };
    for (let i = 0; i < 23; i += 1) state = playRatoCards(playRatoCards(state, []), []);
    expect(new Set(state.trumps.map((card) => card.id)).size).toBe(21);
    expect(state.trumps).toHaveLength(21);
    expect(getRatoPot(state)).toBe(231);
  });

  it('asks who won the chifoudoigt on a tie', () => {
    const tie = playRatoCards(
      playRatoCards(game('12'), ids(c('7'), c('4'))),
      ids(c('10', 'hearts'), c('1', 'hearts')),
    );
    expect(tie).toMatchObject({ step: 'tie', tied: [0, 1], winner: null });
    expect(nextRatoRound(tie)).toBe(tie);
    expect(pickRatoTieWinner(tie, 5)).toBe(tie);
    expect(pickRatoTieWinner(tie, 1).scores[1]?.given).toBe(12);
  });

  it('changes the table only between rounds, and never drops someone mid-game', () => {
    const start = game('12');
    expect(setRatoPlayerCount(start, 3).hands[2]).toHaveLength(3);
    const middle = playRatoCards(start, []);
    expect(setRatoPlayerCount(middle, 3)).toBe(middle);
    const done = playRatoCards(middle, ids(c('10', 'hearts')));
    expect(setRatoPlayerCount(done, 1)).toBe(done);
    const joined = nextRatoRound(setRatoPlayerCount(done, 3));
    expect(joined.hands.map((hand) => hand.length)).toEqual([3, 3, 3]);
  });
});
