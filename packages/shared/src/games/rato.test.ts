import { describe, expect, it } from 'vitest';
import {
  addRatoPlayer,
  createRatoGame,
  createTarot78Deck,
  isRatoRoomCode,
  nextRatoRound,
  pickRatoTieWinner,
  playRatoCards,
  removeRatoPlayer,
  sumRatoCards,
  type RatoGame,
  type TabletopCard,
} from './index.js';

const DECK = createTarot78Deck();
function c(rank: string, suit = 'spades'): TabletopCard {
  const card = DECK.find((entry) => entry.rank === rank && entry.suit === suit);
  if (!card) throw new Error(`Carte inconnue : ${rank} ${suit}`);
  return card;
}
const ids = (...cards: TabletopCard[]) => cards.map((card) => card.id);
const HANDS = {
  ana: [c('7'), c('4'), c('R')],
  bob: [c('10', 'hearts'), c('3', 'hearts'), c('D', 'hearts')],
};

function game(trump: string): RatoGame {
  const base = createRatoGame(['ana', 'bob']);
  const held = new Set(ids(...HANDS.ana, ...HANDS.bob));
  return {
    ...base,
    hands: HANDS,
    drawPile: DECK.filter(
      (card) => card.suit !== 'trump' && card.suit !== 'excuse' && !held.has(card.id),
    ),
    trumps: [c(trump, 'trump')],
    trumpPile: DECK.filter((card) => card.suit === 'trump' && card.rank !== trump),
  };
}
const play = (state: RatoGame, who: string, ...cards: TabletopCard[]) => {
  const next = playRatoCards(state, who, ids(...cards));
  if (!next) throw new Error('coup refusé');
  return next;
};

describe('Le rato', () => {
  it('accepts choices in any order, and the closest total gives the trump', () => {
    const waiting = play(game('12'), 'bob', c('10', 'hearts'));
    expect(waiting.step).toBe('choose');
    const done = play(waiting, 'ana', c('7'), c('4'));
    expect(done).toMatchObject({ step: 'reveal', winner: 'ana', given: { ana: 12 } });
  });

  it('refuses a total above the trump, foreign or repeated cards, and a second choice', () => {
    const state = game('12');
    expect(playRatoCards(state, 'ana', ids(c('7'), c('4'), c('R')))).toBeNull();
    expect(playRatoCards(state, 'ana', ids(c('10', 'hearts')))).toBeNull();
    expect(playRatoCards(state, 'ana', ids(c('4'), c('4')))).toBeNull();
    expect(playRatoCards(state, 'eve', [])).toBeNull();
    expect(playRatoCards(play(state, 'ana', c('4')), 'ana', ids(c('7')))).toBeNull();
  });

  it('only lets a blocked hand pass, and adds a trump when nobody can play', () => {
    expect(playRatoCards(game('12'), 'ana', [])).toBeNull();
    const state = play(play(game('2'), 'ana'), 'bob');
    expect(state).toMatchObject({ step: 'choose', plays: {}, turn: 2, hands: HANDS });
    expect(state.trumps).toHaveLength(2);
    expect(sumRatoCards(state.trumps)).toBeGreaterThan(2);
  });

  it('lets a blocked player pass while the others play', () => {
    const state = play(play(game('3'), 'ana'), 'bob', c('3', 'hearts'));
    expect(state).toMatchObject({ step: 'reveal', winner: 'bob', given: { bob: 3 } });
  });

  it('settles a tie by hand, or when a tied player leaves', () => {
    const hands = { ...HANDS, bob: [c('7', 'hearts'), c('3', 'hearts'), c('D', 'hearts')] };
    const tie = play(play({ ...game('7'), hands }, 'ana', c('7')), 'bob', c('7', 'hearts'));
    expect(tie).toMatchObject({ step: 'tie', tied: ['ana', 'bob'], winner: null });
    expect(pickRatoTieWinner(tie, 'eve')).toBeNull();
    expect(pickRatoTieWinner(tie, 'bob')).toMatchObject({ winner: 'bob', given: { bob: 7 } });
    expect(removeRatoPlayer(tie, 'ana')).toMatchObject({ step: 'reveal', winner: 'bob' });
  });

  it('keeps unplayed cards and always goes back to 3', () => {
    const done = play(play(game('12'), 'ana', c('7'), c('4')), 'bob', c('10', 'hearts'));
    expect(nextRatoRound(game('12'))).toBeNull();
    const next = nextRatoRound(done)!;
    expect(next.hands.ana).toHaveLength(3);
    expect(next.hands.ana).toContainEqual(c('R'));
    expect(next.hands.bob).toHaveLength(3);
    expect(next.trumps).toHaveLength(1);
    expect(next).toMatchObject({ step: 'choose', plays: {}, given: { ana: 12 }, turn: 2 });
  });

  it('never loses or duplicates a card over many rounds with people coming and going', () => {
    let state = createRatoGame(['a', 'b', 'c']);
    for (let i = 0; i < 120; i += 1) {
      if (i % 17 === 5) state = addRatoPlayer(state, `p${i}`);
      if (i % 23 === 11) state = removeRatoPlayer(state, state.players[0]!);
      const { turn } = state;
      for (const id of state.players) {
        if (state.step !== 'choose' || state.turn !== turn) break;
        const pot = sumRatoCards(state.trumps);
        const card = (state.hands[id] ?? []).find((entry) => entry.numericValue <= pot);
        state = play(state, id, ...(card ? [card] : []));
      }
      if (state.step === 'tie') state = pickRatoTieWinner(state, state.tied[0]!)!;
      if (state.step === 'reveal') state = nextRatoRound(state)!;
      const all = [...state.drawPile, ...state.discardPile, ...Object.values(state.hands).flat()];
      expect(new Set(ids(...all)).size).toBe(56);
      expect(all).toHaveLength(56);
      expect(state.players.every((id) => state.hands[id]?.length === 3)).toBe(true);
    }
  });

  it('is recognised by the length of its room code', () => {
    expect(isRatoRoomCode('ABCDE')).toBe(true);
    expect(isRatoRoomCode('ABCD')).toBe(false);
  });
});
