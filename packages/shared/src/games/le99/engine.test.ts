import { describe, expect, it } from 'vitest';
import {
  LE99_HAND_SIZE,
  computeContestPenalty,
  createDeck,
  createInitialRoundState,
  getCurrentPlayerId,
  playCard,
  removePlayerFromRound,
  skipCurrentTurn,
  type Le99Card,
  type Le99EngineState,
} from './index.js';

function makeDeterministicRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeCard(rank: Le99Card['rank'], suit: Le99Card['suit'] = 'spades'): Le99Card {
  return { id: `${rank}_${suit}`, suit, rank };
}

function makeCustomState(overrides: Partial<Le99EngineState> = {}): Le99EngineState {
  return {
    difficulty: 'india',
    phase: 'playing',
    playerOrder: ['p1', 'p2', 'p3'],
    currentTurnIndex: 0,
    turnId: 1,
    direction: 1,
    currentTotal: 0,
    deck: [makeCard('2', 'clubs'), makeCard('3', 'clubs')],
    discard: [],
    hands: {
      p1: [makeCard('K'), makeCard('Q'), makeCard('J'), makeCard('A')],
      p2: [makeCard('9'), makeCard('8'), makeCard('7'), makeCard('6')],
      p3: [makeCard('5'), makeCard('4'), makeCard('3'), makeCard('2')],
    },
    topDiscard: null,
    lastMove: null,
    winnerPlayerId: null,
    ...overrides,
  };
}

const NOW_ISO = '2026-12-22T10:00:00.000Z';

describe('Le 99 pure engine', () => {
  it('creates a 52-card deck and deals 4 cards per player', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    expect(new Set(deck.map((c) => c.id)).size).toBe(52);

    const res = createInitialRoundState(['p1', 'p2', 'p3', 'p4'], 'india', makeDeterministicRng());
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.phase).toBe('playing');
    expect(res.value.currentTotal).toBe(0);
    expect(res.value.hands.p1).toHaveLength(LE99_HAND_SIZE);
    expect(res.value.hands.p2).toHaveLength(LE99_HAND_SIZE);
    expect(res.value.hands.p3).toHaveLength(LE99_HAND_SIZE);
    expect(res.value.hands.p4).toHaveLength(LE99_HAND_SIZE);
    expect(res.value.deck).toHaveLength(52 - 16);
  });

  it('rejects player counts outside 2..10', () => {
    expect(createInitialRoundState(['p1'], 'india').ok).toBe(false);
    expect(
      createInitialRoundState(
        Array.from({ length: 11 }, (_v, i) => `p${i}`),
        'india',
      ).ok,
    ).toBe(false);
  });

  it('handles King = 70 directly and keeps player hand size at 4', () => {
    const state = makeCustomState({ currentTotal: 15 });
    const res = playCard(state, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'K_spades',
      playedAt: NOW_ISO,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.state.currentTotal).toBe(70);
    expect(res.value.move.effect).toBe('king_70');
    expect(res.value.move.message).toBe('Roi posé : 70');
    expect(res.value.state.hands.p1).toHaveLength(4);
    expect(getCurrentPlayerId(res.value.state)).toBe('p2');
  });

  it('handles Queen reversing direction (and same player plays again at 2 players)', () => {
    const state3 = makeCustomState({ playerOrder: ['p1', 'p2', 'p3'], currentTurnIndex: 0, direction: 1 });
    const res3 = playCard(state3, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'Q_spades',
      playedAt: NOW_ISO,
    });
    expect(res3.ok).toBe(true);
    if (!res3.ok) return;
    expect(res3.value.state.direction).toBe(-1);
    expect(res3.value.move.effect).toBe('queen_reverse');
    expect(res3.value.move.message).toBe('Dame : changement de sens');
    expect(getCurrentPlayerId(res3.value.state)).toBe('p3');

    const state2 = makeCustomState({
      playerOrder: ['p1', 'p2'],
      hands: {
        p1: [makeCard('Q'), makeCard('2'), makeCard('3'), makeCard('4')],
        p2: [makeCard('5'), makeCard('6'), makeCard('7'), makeCard('8')],
      },
      currentTurnIndex: 0,
      direction: 1,
    });
    const res2 = playCard(state2, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'Q_spades',
      playedAt: NOW_ISO,
    });
    expect(res2.ok).toBe(true);
    if (!res2.ok) return;
    expect(res2.value.state.direction).toBe(-1);
    expect(getCurrentPlayerId(res2.value.state)).toBe('p1');
  });

  it('requires jackChoice for Jack, supports +10/-10 and clamps floor at 0', () => {
    const state = makeCustomState({ currentTotal: 5 });
    const missing = playCard(state, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'J_spades',
      playedAt: NOW_ISO,
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.code).toBe('JACK_CHOICE_REQUIRED');
    }

    const minus = playCard(state, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'J_spades',
      jackChoice: 'minus10',
      playedAt: NOW_ISO,
    });
    expect(minus.ok).toBe(true);
    if (!minus.ok) return;
    expect(minus.value.state.currentTotal).toBe(0);
    expect(minus.value.move.jackChoice).toBe('minus10');
    expect(minus.value.move.message).toBe('Valet : -10');

    const plus = playCard(state, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'J_spades',
      jackChoice: 'plus10',
      playedAt: NOW_ISO,
    });
    expect(plus.ok).toBe(true);
    if (!plus.ok) return;
    expect(plus.value.state.currentTotal).toBe(15);
    expect(plus.value.move.message).toBe('Valet : +10');
  });

  it('handles Ace = 1, exact ten without leaking numeric total, > 99 reset to 0 and exact 99 win', () => {
    const aceState = makeCustomState({ currentTotal: 29 });
    const aceRes = playCard(aceState, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'A_spades',
      playedAt: NOW_ISO,
    });
    expect(aceRes.ok).toBe(true);
    if (!aceRes.ok) return;
    expect(aceRes.value.state.currentTotal).toBe(30);
    expect(aceRes.value.move.effect).toBe('exact_ten');
    expect(aceRes.value.move.message).not.toContain('30');

    const nicoTenState = makeCustomState({ difficulty: 'nico', currentTotal: 39 });
    const nicoTenRes = playCard(nicoTenState, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'A_spades',
      playedAt: NOW_ISO,
    });
    expect(nicoTenRes.ok).toBe(true);
    if (!nicoTenRes.ok) return;
    expect(nicoTenRes.value.move.effect).toBe('exact_ten');
    expect(nicoTenRes.value.move.message).toContain('cul sec');
    expect(nicoTenRes.value.move.message).not.toContain('40');

    const bustState = makeCustomState({
      currentTotal: 95,
      hands: {
        p1: [makeCard('8'), makeCard('2'), makeCard('3'), makeCard('4')],
        p2: [makeCard('5'), makeCard('6'), makeCard('7'), makeCard('9')],
        p3: [makeCard('A'), makeCard('10'), makeCard('J'), makeCard('Q')],
      },
    });
    const bustRes = playCard(bustState, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: '8_spades',
      playedAt: NOW_ISO,
    });
    expect(bustRes.ok).toBe(true);
    if (!bustRes.ok) return;
    expect(bustRes.value.state.currentTotal).toBe(0);
    expect(bustRes.value.state.phase).toBe('playing');
    expect(bustRes.value.move.effect).toBe('exceeded_99');

    const winState = makeCustomState({ currentTotal: 98 });
    const winRes = playCard(winState, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: 'A_spades',
      playedAt: NOW_ISO,
    });
    expect(winRes.ok).toBe(true);
    if (!winRes.ok) return;
    expect(winRes.value.roundFinished).toBe(true);
    expect(winRes.value.state.phase).toBe('finished');
    expect(winRes.value.state.currentTotal).toBe(99);
    expect(winRes.value.state.winnerPlayerId).toBe('p1');
    expect(winRes.value.move.effect).toBe('exact_99');
  });

  it('recycles discard pile automatically when deck is empty', () => {
    const state = makeCustomState({
      deck: [],
      discard: [makeCard('2', 'hearts'), makeCard('3', 'hearts'), makeCard('4', 'hearts')],
    });
    const res = playCard(
      state,
      {
        playerId: 'p1',
        playerPseudo: 'Sam',
        cardId: 'A_spades',
        playedAt: NOW_ISO,
      },
      makeDeterministicRng(7),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.deckRecycled).toBe(true);
    expect(res.value.state.hands.p1).toHaveLength(4);
    expect(res.value.state.discard).toEqual([makeCard('A', 'spades')]);
    expect(res.value.state.deck).toHaveLength(2);
  });

  it('rejects card not in hand or wrong turn', () => {
    const state = makeCustomState();
    const wrongTurn = playCard(state, {
      playerId: 'p2',
      playerPseudo: 'Alex',
      cardId: '9_spades',
      playedAt: NOW_ISO,
    });
    expect(wrongTurn.ok).toBe(false);
    if (!wrongTurn.ok) expect(wrongTurn.code).toBe('NOT_YOUR_TURN');

    const notInHand = playCard(state, {
      playerId: 'p1',
      playerPseudo: 'Sam',
      cardId: '9_spades',
      playedAt: NOW_ISO,
    });
    expect(notInHand.ok).toBe(false);
    if (!notInHand.ok) expect(notInHand.code).toBe('CARD_NOT_IN_HAND');
  });

  it('computes contest penalties for souka, india and nico', () => {
    const souka = computeContestPenalty(74, 'souka');
    expect(souka.actualTotal).toBe(74);
    expect(souka.penaltySips).toBe(3);

    const india = computeContestPenalty(74, 'india');
    expect(india.penaltySips).toBe(7);

    const nico = computeContestPenalty(42, 'nico');
    expect(nico.penaltySips).toBe(4);

    const low = computeContestPenalty(5, 'india');
    expect(low.penaltySips).toBe(1);

    const zero = computeContestPenalty(0, 'india');
    expect(zero.penaltySips).toBe(0);
    expect(zero.penaltyLabel).toBe('Total à 0 : aucune pénalité (dizaine)');
  });

  it('supports removing a player (returning cards to deck) and skipping current turn', () => {
    const state = makeCustomState();
    const skipped = skipCurrentTurn(state);
    expect(getCurrentPlayerId(skipped)).toBe('p2');
    expect(skipped.turnId).toBe(2);

    const afterRemove = removePlayerFromRound(state, 'p1');
    expect(afterRemove.playerOrder).toEqual(['p2', 'p3']);
    expect(afterRemove.hands.p1).toBeUndefined();
    expect(afterRemove.deck).toHaveLength(state.deck.length + 4);
    expect(getCurrentPlayerId(afterRemove)).toBe('p2');

    // When direction === -1 and active player is removed, turn steps backwards.
    const reversedState = makeCustomState({
      playerOrder: ['p1', 'p2', 'p3'],
      currentTurnIndex: 0,
      direction: -1,
    });
    const afterReverseRemove = removePlayerFromRound(reversedState, 'p1');
    expect(afterReverseRemove.playerOrder).toEqual(['p2', 'p3']);
    expect(getCurrentPlayerId(afterReverseRemove)).toBe('p3');

    const finished = removePlayerFromRound(afterRemove, 'p2');
    expect(finished.phase).toBe('finished');
    expect(finished.winnerPlayerId).toBe('p3');
  });
});
