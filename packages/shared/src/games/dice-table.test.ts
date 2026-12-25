import { describe, expect, it } from 'vitest';
import {
  createDiceTableState,
  DICE_TIER_MS,
  get421Strength,
  isDiceTableBetweenRounds,
  pickLastHand,
  rollDiceTable,
  setDiceTableDifficulty,
  setDiceTablePlayerCount,
  type DiceTableState,
  resetDiceTimer,
  toggleDiceTimer,
} from './dice-table.js';
import type { DieValue } from './types.js';

/** Fait tomber les dés voulus, dans l'ordre. */
function dice(...values: number[]) {
  let index = 0;
  return () => ((values[index++] ?? 1) - 0.5) / 6;
}

function throwAll(state: DiceTableState, ...hands: number[][]): DiceTableState {
  return hands.reduce((current, hand) => rollDiceTable(current, dice(...hand)), state);
}

describe('421 arbitré', () => {
  it('ranks hands by combo, then by faces', () => {
    const hands: DieValue[][] = [
      [4, 2, 1],
      [6, 6, 6],
      [1, 1, 1],
      [6, 5, 4],
      [1, 2, 3],
      [6, 6, 1],
      [5, 5, 6],
      [6, 5, 3],
      [6, 4, 3],
    ];
    const strengths = hands.map(get421Strength);
    expect([...strengths].sort((a, b) => b - a)).toEqual(strengths);
  });

  it('makes the lowest drink the sips of the best hand, and lets the loser start', () => {
    const state = throwAll(createDiceTableState('421', 'souka', 3), [5, 5, 5], [6, 3, 1], [6, 6, 2]);
    expect(state.verdict).toBe('Joueur 1 gagne avec brelan de 5 : Joueur 2 boit 5 gorgées !');
    expect(state.scores[1]?.drunk).toBe(5);
    expect(state.scores[0]?.given).toBe(5);
    expect(state.round421.queue).toEqual([1, 2, 0]);
  });

  it('settles ties for both ends with duels', () => {
    let state = throwAll(
      createDiceTableState('421', 'india', 4),
      [6, 6, 6],
      [6, 6, 6],
      [6, 4, 2],
      [2, 4, 6],
    );
    expect(state.round421).toMatchObject({ stage: 'best', queue: [0, 1] });
    expect(isDiceTableBetweenRounds(state)).toBe(false);
    state = throwAll(state, [6, 4, 2], [4, 2, 1]);
    expect(state.round421).toMatchObject({ stage: 'worst', queue: [2, 3], winner: 1 });
    state = throwAll(state, [1, 1, 2], [6, 4, 2]);
    expect(state.verdict).toBe('Joueur 2 gagne : Joueur 4 boit 8 gorgées !');
  });

  it('replays a full tie, and turns a second loss in a row into a cul sec in nico', () => {
    let state = throwAll(createDiceTableState('421', 'nico', 2), [6, 4, 2], [6, 4, 2]);
    expect(state.round421.throws).toEqual([]);
    state = throwAll(state, [6, 6, 1], [6, 4, 2]);
    expect(state.scores[1]).toMatchObject({ drunk: 4, culSecs: 0 });
    state = throwAll(state, [6, 4, 2], [6, 6, 1]);
    expect(state.scores[1]).toMatchObject({ drunk: 4, culSecs: 1 });
    expect(state.losses).toEqual([0, 0]);
  });
});

describe('Jeu des dés arbitré', () => {
  it('makes every lowest player drink the gap, or shots for 1 against 6', () => {
    const roll = (level: 'souka' | 'india' | 'nico', ...values: number[]) =>
      rollDiceTable(createDiceTableState('jeu-des-des', level, values.length), dice(...values));
    expect(roll('souka', 2, 2, 5).verdict).toBe('Joueur 1 et Joueur 2 boivent chacun 3 gorgées !');
    expect(roll('souka', 1, 6, 6).scores[0]).toMatchObject({ drunk: 5, shots: 0 });
    expect(roll('india', 1, 6, 6).scores[0]).toMatchObject({ drunk: 0, shots: 1 });
    expect(roll('nico', 1, 6, 6).scores[0]).toMatchObject({ drunk: 0, shots: 2 });
    expect(roll('souka', 4, 4).scores.map((score) => score.culSecs)).toEqual([1, 1]);
    expect(roll('nico', 4, 4).scores.map((score) => score.drunk)).toEqual([16, 16]);
  });
});

describe('Jeu du dé arbitré', () => {
  const start = createDiceTableState('le-jeu-du-de', 'souka', 4);

  it('names the neighbours, the giver and the whole table', () => {
    const drunk = (value: number) =>
      rollDiceTable(start, dice(value), 0).scores.map((score) => score.drunk);
    expect(drunk(1)).toEqual([0, 0, 0, 2]);
    expect(drunk(2)).toEqual([0, 2, 0, 0]);
    expect(drunk(3)).toEqual([2, 0, 0, 0]);
    expect(drunk(6)).toEqual([2, 2, 2, 2]);
    expect(rollDiceTable(start, dice(4), 0).scores[0]?.given).toBe(5);
  });

  it('waits for the last hand on a 5 before moving on', () => {
    const waiting = rollDiceTable(start, dice(5), 0);
    expect(rollDiceTable(waiting, dice(3), 0)).toBe(waiting);
    const done = pickLastHand(waiting, 2, 0);
    expect(done.scores[2]?.drunk).toBe(2);
    expect(done.turn).toBe(1);
  });

  const timed = (level: 'souka' | 'india' | 'nico') =>
    toggleDiceTimer(createDiceTableState('le-jeu-du-de', level, 2), 0);
  const sipsAt = (state: DiceTableState, now: number) =>
    rollDiceTable(state, dice(3), now).scores[0]?.drunk;

  it('raises the sips every 5 minutes in india and doubles them in nico', () => {
    expect(sipsAt(timed('india'), DICE_TIER_MS - 1)).toBe(2);
    expect(sipsAt(timed('india'), 2 * DICE_TIER_MS)).toBe(4);
    expect(sipsAt(timed('nico'), 2 * DICE_TIER_MS)).toBe(8);
    expect(sipsAt(timed('souka'), 2 * DICE_TIER_MS)).toBe(2);
    expect(rollDiceTable(timed('india'), dice(4), DICE_TIER_MS).scores[0]?.given).toBe(6);
  });

  it('only counts the time while the timer runs, and starts it on demand', () => {
    const idle = createDiceTableState('le-jeu-du-de', 'india', 2);
    expect(rollDiceTable(idle, dice(3), 0).startedAtMs).toBeNull();
    expect(sipsAt(idle, 9 * DICE_TIER_MS)).toBe(2);
    const paused = toggleDiceTimer(timed('india'), DICE_TIER_MS);
    expect(sipsAt(paused, 9 * DICE_TIER_MS)).toBe(3);
    const resumed = toggleDiceTimer(paused, 9 * DICE_TIER_MS);
    expect(sipsAt(resumed, 10 * DICE_TIER_MS)).toBe(4);
  });

  it('resets the timer and the sips without changing whether it runs', () => {
    const late = 3 * DICE_TIER_MS;
    const running = resetDiceTimer(timed('nico'), late);
    expect(sipsAt(running, late)).toBe(2);
    expect(sipsAt(running, late + DICE_TIER_MS)).toBe(4);
    const paused = resetDiceTimer(toggleDiceTimer(timed('nico'), late), late);
    expect(paused).toMatchObject({ startedAtMs: null, elapsedMs: 0 });
  });

  it('puts the timer back to zero when the level changes after a long game', () => {
    const late = 8 * DICE_TIER_MS;
    for (const level of ['souka', 'india'] as const) {
      const paused = toggleDiceTimer(timed(level), late);
      expect(sipsAt(setDiceTableDifficulty(timed(level), 'nico'), late)).toBe(2);
      expect(sipsAt(setDiceTableDifficulty(paused, 'nico'), late)).toBe(2);
    }
  });
});

describe('421 : nombre de joueurs', () => {
  it('locks the level and the players during a round, and keeps scores between rounds', () => {
    const state = throwAll(createDiceTableState('421', 'souka', 2), [4, 2, 1]);
    expect(setDiceTableDifficulty(state, 'nico')).toBe(state);
    expect(setDiceTablePlayerCount(state, 5)).toBe(state);
    const over = throwAll(state, [6, 6, 3]);
    const bigger = setDiceTablePlayerCount(over, 5);
    expect(bigger.scores).toHaveLength(5);
    expect(bigger.scores.slice(0, 2)).toEqual(over.scores);
    expect(over.scores.some((score) => score.drunk > 0)).toBe(true);
  });

  it('forgets the last throws when the number of players changes', () => {
    const state = throwAll(createDiceTableState('421', 'souka', 2), [4, 2, 1], [6, 6, 3]);
    expect(state.lastThrows).toHaveLength(2);
    expect(setDiceTablePlayerCount(state, 3).lastThrows).toEqual([]);
  });
});
