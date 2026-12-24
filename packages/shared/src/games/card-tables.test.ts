import { describe, expect, it } from 'vitest';
import {
  climbDesert,
  createCardTabletopState,
  createStandard52Deck,
  drawHorseCard,
  getDesertChoices,
  getHorseBets,
  getHorseResults,
  getPileEnds,
  passPileTurn,
  playDoubleFace,
  playThreePilesCall,
  resetHorsesRace,
  setHorseBet,
  setHorsePlayerCount,
  startHorseRace,
  type CardTabletopState,
  type StandardSuit,
  type TabletopCard,
} from './index.js';
import type { DifficultyLevel } from '../catalog/types.js';

const DECK = createStandard52Deck();

function c(rank: string, suit = 'spades'): TabletopCard {
  const card = DECK.find((entry) => entry.rank === rank && entry.suit === suit);
  if (!card) throw new Error(`Carte inconnue : ${rank} ${suit}`);
  return card;
}

describe('Traversée du désert', () => {
  function desert(difficulty: DifficultyLevel, cards: Record<string, TabletopCard> = {}) {
    const base = createCardTabletopState('traversee-du-desert', difficulty);
    return {
      ...base,
      slots: base.slots.map((slot) => ({ ...slot, card: cards[slot.id] ?? c('2') })),
    } satisfies CardTabletopState;
  }

  it('only allows adjacent cards after the first floor, up to the top', () => {
    let state: CardTabletopState = desert('souka');
    expect(getDesertChoices(state)).toHaveLength(4);
    expect(climbDesert(state, 'pyr-2-1')).toBe(state);
    state = climbDesert(state, 'pyr-1-1');
    expect(getDesertChoices(state)).toEqual(['pyr-2-1']);
    state = climbDesert(state, 'pyr-2-1');
    expect(getDesertChoices(state)).toEqual(['pyr-3-1']);
    state = climbDesert(climbDesert(state, 'pyr-3-1'), 'pyr-4-1');
    expect(state.guessOutcome?.kind).toBe('win');
    expect(getDesertChoices(climbDesert(desert('souka'), 'pyr-1-3'))).toEqual([
      'pyr-2-2',
      'pyr-2-3',
    ]);
  });

  it('gives the penalty of each difficulty on a head, ace included', () => {
    const cards = { 'pyr-1-1': c('5'), 'pyr-2-1': c('R') };
    const hit = (level: DifficultyLevel) =>
      climbDesert(climbDesert(desert(level, cards), 'pyr-1-1'), 'pyr-2-1').guessOutcome?.sips;
    expect(hit('souka')).toBe(2);
    expect(hit('india')).toBe(4);
    expect(hit('nico')).toBe(8);
    const ace = climbDesert(desert('nico', { 'pyr-1-1': c('A') }), 'pyr-1-1');
    expect(ace.guessOutcome).toEqual({ kind: 'lose', sips: 14 });
    expect(getDesertChoices(ace)).toEqual([]);
  });
});

describe('Plus ou moins', () => {
  function three(difficulty: DifficultyLevel, next: TabletopCard[]): CardTabletopState {
    return {
      ...createCardTabletopState('plus-ou-moins-version-cartes', difficulty),
      piles: [[c('5')], [c('8')], [c('R')]],
      drawPile: next,
      discardPile: [],
    };
  }

  it('plays plus or minus on both spots, against the card already there', () => {
    const draws = [c('7'), c('6', 'hearts'), c('9'), c('8', 'clubs')];
    let state = playThreePilesCall(three('souka', draws), 0, 'top', 'higher');
    // En bas, la place est libre : on se compare au centre (5), et « plus » y est permis.
    state = playThreePilesCall(state, 0, 'bottom', 'higher');
    expect(getPileEnds(state.piles[0] ?? [])).toMatchObject({
      center: { rank: '5' },
      top: { rank: '7' },
      bottom: { rank: '6' },
    });
    expect(passPileTurn(state)).toBe(state);
    state = playThreePilesCall(state, 0, 'top', 'higher');
    expect(state.streak).toBe(3);
    expect(passPileTurn(state).streak).toBe(0);
    // Le 8 bat le centre, mais il est bien « moins » que le 9 en haut.
    state = playThreePilesCall(state, 0, 'top', 'lower');
    expect(getPileEnds(state.piles[0] ?? [])).toMatchObject({
      center: { rank: '5' },
      top: { rank: '8' },
      bottom: { rank: '6' },
    });
    expect(state.piles[0]).toHaveLength(5);
  });

  it('drinks every card turned in the column, replaced ones included', () => {
    let state = three('souka', [c('7'), c('9'), c('2'), c('10')]);
    state = playThreePilesCall(state, 0, 'top', 'higher');
    state = playThreePilesCall(state, 0, 'top', 'higher');
    state = playThreePilesCall(state, 0, 'top', 'higher');
    expect(state.lastMessage).toContain('Joueur 1 boit 4 gorgées');
    expect(getPileEnds(state.piles[0] ?? [])).toMatchObject({ top: null, bottom: null });
  });

  it('drinks and replaces only the failed pile', () => {
    const state = playThreePilesCall(three('india', [c('2'), c('10')]), 0, 'top', 'higher');
    expect(state.lastMessage).toContain('Joueur 1 boit 2 gorgées');
    expect(state.piles.map((pile) => pile.length)).toEqual([1, 1, 1]);
    expect(state.piles[0]?.[0]?.rank).toBe('10');
    expect(state.piles[1]?.[0]?.rank).toBe('8');
  });

  it('treats the same value as a cul sec, except in souka', () => {
    const tie = (level: DifficultyLevel) =>
      playThreePilesCall(three(level, [c('5', 'hearts'), c('10')]), 0, 'bottom', 'higher').lastMessage;
    expect(tie('india')).toContain('cul sec');
    expect(tie('souka')).toContain('Joueur 1 boit 2 gorgées');
  });
});

describe('Double face', () => {
  const face = (difficulty: DifficultyLevel, draws: TabletopCard[], streak = 0) => ({
    ...createCardTabletopState('double-face', difficulty),
    piles: [[c('5')]],
    drawPile: draws,
    discardPile: [],
    streak,
  });
  const first = (state: CardTabletopState) => state.players?.scores[0];

  it('gives or drinks the souka scale, one card each', () => {
    const right = playDoubleFace(face('souka', [c('R', 'hearts')]), 'red');
    expect(first(right)).toMatchObject({ drunk: 0, given: 5 });
    expect(right.players?.turn).toBe(1);
    expect(first(playDoubleFace(face('souka', [c('8')]), 'red'))).toMatchObject({ drunk: 2 });
    expect(first(playDoubleFace(face('souka', [c('A')]), 'red'))).toMatchObject({ shots: 1 });
  });

  it('grows the india bank until someone misses and drinks it', () => {
    const next = playDoubleFace(face('india', [c('9', 'hearts')]), 'red');
    expect(next).toMatchObject({ streak: 1, lastMessage: expect.stringContaining('banque') });
    const lost = playDoubleFace(face('india', [c('9', 'clubs')], 3), 'red');
    expect(first(lost)).toMatchObject({ drunk: 6, culSecs: 0 });
    expect(lost.streak).toBe(0);
  });

  it('makes two equal cards in a row a cul sec in india and nico, not in souka', () => {
    for (const level of ['india', 'nico'] as const) {
      const lost = playDoubleFace(face(level, [c('5', 'clubs')], 3), 'red');
      expect(first(lost)).toMatchObject({ drunk: 0, culSecs: 1 });
      expect(lost.streak).toBe(0);
      const won = playDoubleFace(face(level, [c('5', 'hearts')], 3), 'red');
      expect(won.lastMessage).toContain('distribue un cul sec');
      expect(won.streak).toBe(level === 'india' ? 4 : 0);
    }
    expect(first(playDoubleFace(face('souka', [c('5', 'clubs')]), 'red'))?.culSecs).toBe(0);
  });
});

describe('Jeu des chevaux : mises', () => {
  function race(difficulty: DifficultyLevel, draws: TabletopCard[], milestones: TabletopCard[]) {
    let state = setHorsePlayerCount(createCardTabletopState('jeu-des-chevaux', difficulty), 2);
    state = setHorseBet(state, 0, { suit: 'hearts', sips: 4 });
    expect(startHorseRace(state)).toBe(state);
    state = startHorseRace(setHorseBet(state, 1, { suit: 'spades', sips: 99 }));
    return {
      ...state,
      drawPile: draws,
      horses: {
        ...state.horses!,
        milestones: milestones.map((card, i) => ({ step: i + 1, card, revealed: false })),
      },
    } satisfies CardTabletopState;
  }
  const draws = (suit: StandardSuit) => ['2', '3', '4', '5', '6'].map((rank) => c(rank, suit));
  const clubs = ['7', '8', '9', '10', 'D'].map((rank) => c(rank, 'clubs'));

  it('records bets, locks them, then pays out at the finish', () => {
    let state: CardTabletopState = race('souka', draws('hearts'), clubs);
    expect(getHorseBets(state).bets[1]).toEqual({ suit: 'spades', sips: 10 });
    expect(setHorseBet(state, 0, { suit: 'clubs', sips: 1 })).toBe(state);
    for (let i = 0; i < 5; i += 1) state = drawHorseCard(state);
    expect(state.horses?.winnerSuit).toBe('hearts');
    expect(state.horses?.milestones.every((entry) => entry.revealed)).toBe(true);
    expect(getHorseResults(state)).toEqual([
      { player: 1, sips: 4, won: true },
      { player: 2, sips: 10, won: false },
    ]);
    state = resetHorsesRace(state);
    expect(getHorseBets(state)).toMatchObject({ locked: false, bets: [{ sips: 4 }, { sips: 10 }] });
  });

  it('chains milestones and makes the other backers drink in india', () => {
    const state = drawHorseCard(
      race('india', draws('hearts'), [c('7', 'hearts'), c('8', 'spades'), ...clubs.slice(2)]),
    );
    expect(state.horses?.positions).toMatchObject({ hearts: 2, spades: 1 });
    // Cœur aux paliers 1 et 2 : J2 boit 3. Pique au palier 1 : J1 boit 1.
    expect(state.lastMessage).toContain('J1 boit 1, J2 boit 3');
  });

  it('does not move another horse on a milestone in nico', () => {
    const state = drawHorseCard(race('nico', draws('hearts'), clubs));
    expect(state.horses?.positions).toMatchObject({ hearts: 1, clubs: 0 });
    expect(state.lastMessage).toContain('reculer un valet');
  });
});
