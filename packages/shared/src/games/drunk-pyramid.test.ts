import { describe, expect, it } from 'vitest';
import {
  attackPyramid,
  callPyramidBluff,
  createDrunkPyramidState,
  createStandard52Deck,
  defendPyramid,
  getPyramidFloor,
  giveUpPyramid,
  nextPyramidDuel,
  pickPyramidAttacker,
  revealPyramidDuel,
  setPyramidPlayerCount,
  type DrunkPyramidState,
  type TabletopCard,
} from './index.js';

const DECK = createStandard52Deck();
function c(rank: string, suit = 'hearts'): TabletopCard {
  const card = DECK.find((entry) => entry.rank === rank && entry.suit === suit);
  if (!card) throw new Error(`Carte inconnue : ${rank} ${suit}`);
  return card;
}
const ids = (cards: TabletopCard[]) => cards.map((card) => card.id);

/** Étage 3, carte demandée : 2 de Cœur. Joueur 1 attaque joueur 2. */
function duel(attack: TabletopCard[], defense: TabletopCard[]): DrunkPyramidState {
  const base = createDrunkPyramidState(3);
  return {
    ...base,
    current: 7,
    pyramid: base.pyramid.map((card, i) => (i === 7 ? c('2') : card)),
    hands: [attack, defense, []],
  };
}
const fight = (attack: TabletopCard[], defense: TabletopCard[]) =>
  revealPyramidDuel(
    defendPyramid(attackPyramid(duel(attack, defense), 1, ids(attack)), ids(defense)),
  );
const drunk = (state: DrunkPyramidState) => state.scores.map((score) => score.drunk);

describe('Pyramide de l’ivresse', () => {
  it('deals 3 cards each and 10 cards from floor 1 to floor 4', () => {
    const state = createDrunkPyramidState(12);
    expect(state.hands.every((hand) => hand.length === 3)).toBe(true);
    expect(state.pyramid.map((_, i) => getPyramidFloor(i))).toEqual([1, 1, 1, 1, 2, 2, 2, 3, 3, 4]);
    const all = [...state.hands.flat(), ...state.pyramid, ...state.drawPile];
    expect(new Set(ids(all)).size).toBe(52);
  });

  it('makes the lower total drink, and the winner attacks next', () => {
    const state = fight([c('5'), c('4', 'clubs')], [c('8')]);
    expect(drunk(state)).toEqual([0, 3, 0]);
    expect(state).toMatchObject({ step: 'reveal', nextAttacker: 0, shown: 'both' });
    expect(state.verdict).toContain('Joueur 1 gagne 9 à 8 : Joueur 2 boit 3 gorgées');
    expect(fight([c('5')], [c('8')]).nextAttacker).toBe(1);
  });

  it('loses without the suit, and the ace of the suit always wins', () => {
    expect(drunk(fight([c('R', 'clubs'), c('D', 'clubs')], [c('3')]))).toEqual([3, 0, 0]);
    expect(drunk(fight([c('R'), c('D')], [c('A')]))).toEqual([3, 0, 0]);
    expect(drunk(fight([c('R')], [c('A', 'clubs')]))).toEqual([0, 3, 0]);
  });

  it('makes both drink without the suit or on a tie, the highest card taking the role', () => {
    const noSuit = fight([c('9', 'clubs')], [c('R', 'spades')]);
    expect(drunk(noSuit)).toEqual([3, 3, 0]);
    expect(noSuit.nextAttacker).toBe(1);
    const lowTotal = fight([c('5', 'clubs'), c('9', 'clubs')], [c('R', 'spades')]);
    expect(lowTotal).toMatchObject({ step: 'reveal', nextAttacker: 1 });
    const tie = fight([c('5'), c('4', 'clubs')], [c('6'), c('3', 'clubs')]);
    expect(drunk(tie)).toEqual([3, 3, 0]);
    expect(tie.nextAttacker).toBe(1);
    const perfect = fight([c('9', 'clubs')], [c('9', 'spades')]);
    expect(perfect.step).toBe('role');
    expect(nextPyramidDuel(perfect)).toBe(perfect);
    expect(pickPyramidAttacker(perfect, 2)).toBe(perfect);
    expect(pickPyramidAttacker(perfect, 0)).toMatchObject({ step: 'reveal', nextAttacker: 0 });
  });

  it('doubles a wrong bluff call and punishes a real bluff', () => {
    const honest = callPyramidBluff(attackPyramid(duel([c('5')], [c('8')]), 1, ids([c('5')])));
    expect(drunk(honest)).toEqual([0, 6, 0]);
    expect(honest).toMatchObject({ nextAttacker: 0, shown: 'attack' });
    const liar = callPyramidBluff(
      attackPyramid(duel([c('5', 'clubs')], [c('8')]), 1, ids([c('5', 'clubs')])),
    );
    expect(drunk(liar)).toEqual([3, 0, 0]);
    expect(liar.nextAttacker).toBe(1);
  });

  it('halves the sips for whoever gives up, without showing the cards', () => {
    const attacked = attackPyramid(duel([c('5')], [c('8')]), 1, ids([c('5')]));
    expect(giveUpPyramid(attacked)).toMatchObject({ nextAttacker: 0, shown: 'none' });
    expect(drunk(giveUpPyramid(attacked))).toEqual([0, 2, 0]);
    const answered = defendPyramid(attacked, ids([c('8')]));
    expect(drunk(giveUpPyramid(answered))).toEqual([2, 0, 0]);
    expect(giveUpPyramid(answered).nextAttacker).toBe(1);
  });

  it('refuses an empty attack, oneself as a target and moves out of turn', () => {
    const start = duel([c('5')], [c('8')]);
    expect(attackPyramid(start, 1, [])).toBe(start);
    expect(attackPyramid(start, 0, ids([c('5')]))).toBe(start);
    expect(attackPyramid(start, 1, ids([c('8')]))).toBe(start);
    expect(revealPyramidDuel(start)).toBe(start);
    expect(giveUpPyramid(start)).toBe(start);
  });

  it('refills hands after each duel and deals a new pyramid after the top', () => {
    let state = createDrunkPyramidState(12);
    for (let i = 0; i < 10; i += 1) {
      expect(state.current).toBe(i);
      const target = (state.attacker + 1) % 12;
      state = attackPyramid(state, target, ids([...state.hands[state.attacker]!]));
      state = revealPyramidDuel(defendPyramid(state, ids([...state.hands[target]!])));
      if (state.step === 'role') state = pickPyramidAttacker(state, target);
      const { scores } = state;
      state = nextPyramidDuel(state);
      expect(state.scores).toBe(scores);
      expect(state.hands.every((hand) => hand.length === 3)).toBe(true);
      const all = [...state.hands.flat(), ...state.pyramid, ...state.drawPile, ...state.discardPile];
      expect(new Set(ids(all)).size).toBe(52);
    }
    expect(state.current).toBe(0);
  });

  it('changes the table only between duels, and never drops someone mid-game', () => {
    const start = createDrunkPyramidState(3);
    expect(setPyramidPlayerCount(start, 5).hands[4]).toHaveLength(3);
    const attacked = attackPyramid(start, 1, [start.hands[0]![0]!.id]);
    expect(setPyramidPlayerCount(attacked, 4)).toBe(attacked);
    const settled = setPyramidPlayerCount(giveUpPyramid(attacked), 4);
    expect(settled.scores).toHaveLength(4);
    expect(setPyramidPlayerCount(settled, 3)).toBe(settled);
  });
});
