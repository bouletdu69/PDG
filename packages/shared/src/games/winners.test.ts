import { describe, expect, it } from 'vitest';
import {
  createCardTabletopState,
  drawHorseCard,
  resetHorsesRace,
  setHorseBet,
  setHorsePlayerCount,
  startHorseRace,
  type TabletopCard,
} from './tabletop.js';
import { getCardTabletopWinners, getLeastDrinkers, getTopScorers } from './winners.js';

describe('gagnants', () => {
  it('ranks by sips, shots and cul secs, and ignores a table without a loser', () => {
    expect(getLeastDrinkers([{ drunk: 4 }, { drunk: 2 }, { drunk: 2 }])).toEqual([1, 2]);
    expect(getLeastDrinkers([{ drunk: 6 }, { drunk: 2, shots: 1 }])).toEqual([0]);
    expect(getLeastDrinkers([{ drunk: 9 }, { drunk: 0, culSecs: 1 }])).toEqual([0]);
    expect(getLeastDrinkers([{ drunk: 3 }, { drunk: 3 }])).toBeUndefined();
    expect(getLeastDrinkers([{ drunk: 3 }])).toBeUndefined();
    expect(getLeastDrinkers([])).toBeUndefined();
    expect(getTopScorers([0, 0])).toBeUndefined();
    expect(getTopScorers([1, 3, 0])).toEqual([1]);
  });

  it('keeps the horse races won across several races', () => {
    let state = setHorsePlayerCount(createCardTabletopState('jeu-des-chevaux', 'souka'), 2);
    state = setHorseBet(state, 0, { suit: 'hearts', sips: 2 });
    state = startHorseRace(setHorseBet(state, 1, { suit: 'spades', sips: 2 }));
    const card = { ...state.horses!.milestones[0]!.card, suit: 'spades' } as TabletopCard;
    state = drawHorseCard({
      ...state,
      horses: {
        ...state.horses!,
        positions: { hearts: 0, diamonds: 0, spades: 5, clubs: 0 },
        milestones: state.horses!.milestones.map((entry) => ({ ...entry, card, revealed: false })),
      },
    });
    expect(state.horses?.winnerSuit).toBe('spades');
    expect(state.horseWins).toEqual([0, 1]);
    expect(getCardTabletopWinners(resetHorsesRace(state))).toEqual([1]);
    expect(getCardTabletopWinners(createCardTabletopState('la-gay-guerre', 'souka'))).toBeUndefined();
  });
});
