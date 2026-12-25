import { describe, expect, it } from 'vitest';
import {
  climbDesert,
  createCardTabletopState,
  createStandard52Deck,
  answerHorseBack,
  dealNewHorseCards,
  drawHorseCard,
  needsNewHorseCards,
  getDesertChoices,
  getHorseBets,
  getHorseResults,
  getPileEnds,
  passPileTurn,
  playDoubleFace,
  playThreePilesCall,
  resetHorsesRace,
  setCardTabletopDifficulty,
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
  const draws = (suit: StandardSuit) => ['2', '3', '4', '5', '6', '7'].map((rank) => c(rank, suit));
  const clubs = ['7', '8', '9', '10', 'D'].map((rank) => c(rank, 'clubs'));

  it('records bets, locks them, then pays out at the finish', () => {
    let state: CardTabletopState = race('souka', [], draws('hearts').slice(0, 5));
    expect(getHorseBets(state).bets[1]).toEqual({ suit: 'spades', sips: 10 });
    expect(setHorseBet(state, 0, { suit: 'clubs', sips: 1 })).toBe(state);
    for (let i = 0; i < 5; i += 1) state = drawHorseCard(state);
    // Le dernier palier de carte n'est pas l'arrivée.
    expect(state.horses).toMatchObject({ winnerSuit: null, positions: { hearts: 5, clubs: 0 } });
    expect(getHorseResults(state)).toEqual([]);
    expect(state.horses?.milestones.every((entry) => entry.revealed)).toBe(true);
    state = dealNewHorseCards({ ...state, drawPile: [c('7', 'hearts'), ...clubs] });
    state = drawHorseCard(state);
    expect(state.horses).toMatchObject({ winnerSuit: 'hearts', positions: { hearts: 6 } });
    expect(state.lastMessage).toBe(
      'Carte palier 1 : 7 de Cœur · Valet de Cœur à l’arrivée · Victoire !',
    );
    expect(drawHorseCard(state)).toBe(state);
    expect(getHorseResults(state)).toEqual([
      { player: 1, sips: 4, won: true },
      { player: 2, sips: 10, won: false },
    ]);
    state = resetHorsesRace(state);
    expect(getHorseBets(state)).toMatchObject({ locked: false, bets: [{ sips: 4 }, { sips: 10 }] });
  });

  it('moves one jack per column card, never from the deck, and makes the others drink in india', () => {
    const column = [
      c('7', 'hearts'),
      c('8', 'diamonds'),
      c('9', 'spades'),
      c('10', 'clubs'),
      c('D', 'hearts'),
    ];
    let state: CardTabletopState = race('india', draws('hearts'), column);
    const { drawPile, discardPile } = state;
    state = drawHorseCard(state);
    expect(state.horses?.positions).toEqual({ hearts: 1, diamonds: 0, spades: 0, clubs: 0 });
    expect(state.lastMessage).toBe('Carte palier 1 : 7 de Cœur · Valet de Cœur au palier 1 · J2 boit 1');
    for (let i = 0; i < 3; i += 1) state = drawHorseCard(state);
    // Quatre valets au palier 1 et quatre cartes retournées.
    expect(state.horses?.positions).toEqual({ hearts: 1, diamonds: 1, spades: 1, clubs: 1 });
    expect(state.horses?.milestones.map((entry) => entry.revealed)).toEqual([
      true, true, true, true, false,
    ]);
    expect(state.lastMessage).toContain('J1 boit 1, J2 boit 1');
    expect(state.drawPile).toBe(drawPile);
    expect(state.discardPile).toBe(discardPile);
  });

  /** Les 5 premières cartes sont retournées, avec les valets aux paliers voulus. */
  function secondLot(
    difficulty: DifficultyLevel,
    positions: Record<StandardSuit, number>,
    drawPile: TabletopCard[],
  ): CardTabletopState {
    const start = race(difficulty, drawPile, clubs);
    return {
      ...start,
      discardPile: [],
      horses: {
        ...start.horses,
        positions,
        milestones: start.horses.milestones.map((entry) => ({ ...entry, revealed: true })),
      },
    };
  }

  it('deals 5 new cards once all are turned, then turns one per draw from step 1', () => {
    const next = [...draws('spades').slice(0, 5), c('8', 'hearts'), c('9', 'hearts')];
    let state = secondLot('india', { hearts: 3, diamonds: 5, spades: 3, clubs: 5 }, next);
    expect(needsNewHorseCards(state)).toBe(true);
    expect(drawHorseCard(state)).toBe(state);
    state = dealNewHorseCards(state);
    expect(state.horses?.milestones.map((entry) => entry.revealed)).toEqual(Array(5).fill(false));
    expect(state.horses?.lot).toBe(2);
    expect(dealNewHorseCards(state)).toBe(state);
    state = drawHorseCard(state);
    expect(state.horses?.positions).toMatchObject({ hearts: 3, spades: 4 });
    state = drawHorseCard(state);
    expect(state.horses?.positions).toMatchObject({ hearts: 3, spades: 5 });
    expect(state.horses?.milestones.map((entry) => entry.revealed)).toEqual([
      true, true, false, false, false,
    ]);
    state = drawHorseCard(state);
    expect(state.horses?.winnerSuit).toBe('spades');
    // L'arrivée n'est pas un palier : seules les mises se paient.
    expect(state.lastMessage).not.toContain('boit');
  });

  it('keeps the 48 cards when the level changes during a race, or when new cards are dealt', () => {
    const total = (state: CardTabletopState) =>
      state.drawPile.length +
      state.discardPile.length +
      state.horses!.milestones.length +
      (state.horses!.adjacent ?? []).length;
    let state = setHorsePlayerCount(createCardTabletopState('jeu-des-chevaux', 'nico'), 2);
    state = setHorseBet(setHorseBet(state, 0, { suit: 'hearts', sips: 2 }), 1, { suit: 'clubs', sips: 2 });
    state = startHorseRace(state);
    expect(total(state)).toBe(48);
    state = setCardTabletopDifficulty(setCardTabletopDifficulty(state, 'india'), 'nico');
    expect(state.horses?.adjacent).toHaveLength(4);
    expect(total(state)).toBe(48);
    const horses = state.horses!;
    const milestones = horses.milestones.map((entry) => ({ ...entry, revealed: true }));
    expect(total(dealNewHorseCards({ ...state, horses: { ...horses, milestones } }))).toBe(48);
  });

  it('offers one step back per player, wherever the horses are, even when nico starts mid-race', () => {
    const start = race('india', draws('hearts'), clubs);
    const horses = {
      ...start.horses,
      positions: { hearts: 4, diamonds: 0, spades: 5, clubs: 3 },
      milestones: start.horses.milestones.map((entry) => ({ ...entry, revealed: entry.step <= 4 })),
    };
    const drawPile = ['2', '3', '4', '5', '6'].map((rank) => c(rank, 'spades'));
    const state = setCardTabletopDifficulty({ ...start, drawPile, horses }, 'nico');
    expect(state.horses?.adjacent?.map((entry) => entry.revealed)).toEqual([true, true, true, false]);
    // Trois piques d'un coup : un seul recul, même si le valet de pique est déjà loin devant.
    expect(state.horses?.pendingBacks).toEqual([{ suit: 'spades' }]);
    const refused = answerHorseBack(state, null);
    expect(refused.horses?.pendingBacks).toEqual([]);
    expect(refused.horses?.positions).toEqual(horses.positions);
    // Changer de niveau puis revenir ne redonne pas le choix refusé.
    const again = setCardTabletopDifficulty(setCardTabletopDifficulty(refused, 'india'), 'nico');
    expect(again.horses?.adjacent).toHaveLength(4);
    expect(again.horses?.pendingBacks).toEqual([]);
    expect(answerHorseBack(state, 'clubs').horses?.positions.clubs).toBe(2);
  });

  it('asks all the backers of a suit once: one step back, 2 sips each', () => {
    let state = setHorsePlayerCount(createCardTabletopState('jeu-des-chevaux', 'nico'), 3);
    (['hearts', 'spades', 'hearts'] as const).forEach((suit, player) => {
      state = setHorseBet(state, player, { suit, sips: 2 });
    });
    state = startHorseRace(state);
    const horses = state.horses!;
    // Le valet de cœur est encore au départ : ses parieurs choisissent quand même.
    state = drawHorseCard({
      ...state,
      horses: {
        ...horses,
        positions: { hearts: 0, diamonds: 1, spades: 2, clubs: 0 },
        milestones: horses.milestones.map((entry, i) => ({
          ...entry,
          card: c('9', 'diamonds'),
          revealed: i === 0,
        })),
        adjacent: horses.adjacent!.map((entry) => ({ ...entry, card: c('R', 'hearts') })),
      },
    });
    expect(state.horses?.pendingBacks).toEqual([{ suit: 'hearts' }]);
    const back = answerHorseBack(state, 'spades');
    expect(back.horses).toMatchObject({ pendingBacks: [], positions: { spades: 1 } });
    expect(back.lastMessage).toContain('J1, J3 boivent 2 chacun');
  });

  it('turns an adjacent card in nico once both milestones on its right are open', () => {
    const start = race('nico', [], [c('7', 'hearts'), c('8', 'hearts'), ...clubs]);
    expect(start.horses.adjacent).toHaveLength(4);
    let state: CardTabletopState = {
      ...start,
      horses: {
        ...start.horses,
        milestones: start.horses.milestones.slice(0, 5),
        adjacent: ['spades', 'clubs', 'clubs', 'clubs'].map((suit, i) => ({
          step: i + 1,
          card: c('R', suit as StandardSuit),
          revealed: false,
        })),
      },
    };
    state = drawHorseCard(state);
    expect(state.horses?.positions).toMatchObject({ hearts: 1, clubs: 0 });
    expect(state.horses?.pendingBacks).toEqual([]);
    state = drawHorseCard(state);
    expect(state.horses?.adjacent?.map((entry) => entry.revealed)).toEqual([true, false, false, false]);
    expect(state.horses?.pendingBacks).toEqual([{ suit: 'spades' }]);
    expect(drawHorseCard(state)).toBe(state);
    expect(answerHorseBack(state, 'spades')).toBe(state);
    expect(answerHorseBack(state, 'clubs')).toBe(state);
    const back = answerHorseBack(state, 'hearts');
    expect(back.horses?.positions.hearts).toBe(1);
    expect(back.lastMessage).toContain('J2 boit 2');
    expect(answerHorseBack(state, null).horses).toMatchObject({
      positions: { hearts: 2 },
      pendingBacks: [],
    });
    expect(setCardTabletopDifficulty(state, 'india').horses).toMatchObject({
      adjacent: [],
      pendingBacks: [],
    });
  });
});
