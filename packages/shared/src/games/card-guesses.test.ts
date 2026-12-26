import { describe, expect, it } from 'vitest';
import {
  answerAutobus,
  answerFlower,
  clearPile,
  createCardTabletopState,
  createStandard52Deck,
  drawSecretDealerCard,
  getAutobusAnswers,
  getDealerChoices,
  getFlowerAnswers,
  getCardPlayers,
  guessDealerCard,
  nextFlowerPlayer,
  passPileTurn,
  playDuelRound,
  playPileCalls,
  redealBoard,
  setCardTabletopDifficulty,
  setCardPlayerCount,
  setDealerAce,
  climbDesert,
  playThreePilesCall,
  reshuffleDrawPile,
  type CardTabletopState,
  type FlowerAnswer,
  type TabletopCard,
} from './index.js';
import type { DifficultyLevel } from '../catalog/types.js';

const DECK = createStandard52Deck();

/** `c('R', 'hearts')` : carte réelle du paquet. */
function c(rank: string, suit = 'spades'): TabletopCard {
  const card = DECK.find((entry) => entry.rank === rank && entry.suit === suit);
  if (!card) throw new Error(`Carte inconnue : ${rank} ${suit}`);
  return card;
}

function pile(difficulty: DifficultyLevel, top: TabletopCard, next: TabletopCard[]) {
  return {
    ...createCardTabletopState('plu-ou-moin', difficulty),
    piles: [[top]],
    drawPile: next,
    discardPile: [],
  } satisfies CardTabletopState;
}

describe('Purple : annonces validées', () => {
  it('accepts a correct combo and unlocks passing at 3 cards, keeping the pile', () => {
    let state = pile('india', c('5'), [c('8', 'hearts'), c('3'), c('9')]);
    expect(passPileTurn(state)).toBe(state);
    state = playPileCalls(state, ['red', 'black', 'higher']);
    expect(state.guessOutcome ?? null).toBeNull();
    expect(state.streak).toBe(3);
    state = passPileTurn(state);
    expect(state.streak).toBe(0);
    expect(state.piles[0]).toHaveLength(4);
  });

  it('requires 5 cards in nico', () => {
    const state = playPileCalls(pile('nico', c('2'), [c('3'), c('4'), c('5')]), [
      'higher',
      'higher',
      'higher',
    ]);
    expect(passPileTurn(state)).toBe(state);
  });

  it('makes the player drink the whole pile on error, then restarts', () => {
    let state = playPileCalls(pile('india', c('5'), [c('8'), c('9'), c('2')]), ['red', 'higher']);
    expect(state.guessOutcome).toEqual({ kind: 'lose', sips: 3 });
    expect(playPileCalls(state, ['red'])).toBe(state);
    state = clearPile(state, 0);
    expect(state.guessOutcome).toBeNull();
    expect(state.piles[0]).toHaveLength(1);
  });

  it('can restart once the whole deck sits on the pile', () => {
    const dry = { ...pile('india', c('5'), []), piles: [[c('4'), c('5')]] };
    expect(playPileCalls(dry, ['red']).guessOutcome ?? null).toBeNull();
    const cleared = clearPile(dry, 0);
    expect(cleared.piles[0]).toHaveLength(1);
    expect(cleared.drawPile.length + cleared.discardPile.length).toBe(1);
  });

  it('gives a cul sec on a tie, only for plus / moins', () => {
    const tie = playPileCalls(pile('india', c('5'), [c('5', 'hearts')]), ['higher']);
    expect(tie.guessOutcome?.kind).toBe('cul_sec');
    const colour = playPileCalls(pile('india', c('5'), [c('5', 'hearts')]), ['red']);
    expect(colour.streak).toBe(1);
  });
});

describe('L’autobus : 4 paliers arbitrés', () => {
  function bus(difficulty: DifficultyLevel, cards: TabletopCard[]): CardTabletopState {
    const base = createCardTabletopState('l-autobus', difficulty);
    return { ...base, slots: base.slots.map((slot, i) => ({ ...slot, card: cards[i]! })) };
  }

  it('wins after 4 correct answers, the last one being the suit', () => {
    let state = bus('souka', [c('5', 'hearts'), c('9'), c('7'), c('R', 'clubs')]);
    state = answerAutobus(state, 'red');
    state = answerAutobus(state, 'higher');
    state = answerAutobus(state, 'between');
    expect(getAutobusAnswers(state)).toEqual(['hearts', 'diamonds', 'spades', 'clubs']);
    state = answerAutobus(state, 'clubs');
    expect(state.guessOutcome?.kind).toBe('win');
  });

  it('applies the penalty of each difficulty and restarts at stage 1', () => {
    const cards = [c('5', 'hearts'), c('9'), c('7'), c('2')];
    const lose = (level: DifficultyLevel) =>
      answerAutobus(answerAutobus(bus(level, cards), 'red'), 'lower');
    expect(lose('souka').guessOutcome).toEqual({ kind: 'lose', sips: 4 });
    expect(lose('nico').guessOutcome).toEqual({ kind: 'lose', sips: 14 });
    const restarted = redealBoard(lose('souka'));
    expect(getAutobusAnswers(restarted)).toEqual(['red', 'black']);
  });

  it('treats a tie as a cul sec except in souka, and ignores answers of another stage', () => {
    const cards = [c('5', 'hearts'), c('5'), c('7'), c('2')];
    const tie = (level: DifficultyLevel) =>
      answerAutobus(answerAutobus(bus(level, cards), 'red'), 'higher').guessOutcome;
    expect(tie('india')?.kind).toBe('cul_sec');
    expect(tie('souka')).toEqual({ kind: 'lose', sips: 4 });
    const start = bus('india', cards);
    expect(answerAutobus(start, 'hearts')).toBe(start);
  });
});

describe('La fleure : 7 annonces arbitrées', () => {
  const CARDS = [
    c('4', 'hearts'),
    c('9', 'spades'),
    c('6', 'clubs'),
    c('V', 'hearts'),
    c('8', 'diamonds'),
    c('R', 'spades'),
    c('9', 'clubs'),
  ];
  const RIGHT: FlowerAnswer[] = ['even', 'black', 'lower', 'present', 'between', 'spades', 'present'];
  const WRONG: FlowerAnswer[] = ['odd', 'red', 'higher', 'absent', 'outside', 'hearts', 'absent'];

  function flower(difficulty: DifficultyLevel, cards = CARDS): CardTabletopState {
    const base = setCardPlayerCount(createCardTabletopState('la-fleure', difficulty), 3);
    return { ...base, slots: base.slots.map((slot, i) => ({ ...slot, card: cards[i]! })) };
  }
  const play = (state: CardTabletopState, answers: FlowerAnswer[]) =>
    answers.reduce(answerFlower, state);

  it.each([
    ['souka', 34],
    ['india', 4 + 5 + 3 + 5 + 3 + 5 + 4],
    ['nico', 4 + 9 + 6 + 11 + 8 + 13 + 9],
  ] as const)('counts given or drunk sips over the 7 cards in %s', (level, total) => {
    expect(getCardPlayers(play(flower(level), RIGHT)).scores[0]).toMatchObject({ drunk: 0, given: total });
    expect(getCardPlayers(play(flower(level), WRONG)).scores[0]).toMatchObject({ drunk: total, given: 0 });
  });

  it('names who drinks or gives, and treats a tie as a miss', () => {
    expect(play(flower('souka'), ['even']).lastMessage).toContain('Joueur 1 distribue 1 gorgée.');
    const tie = CARDS.map((card, i) => (i === 2 ? c('9', 'clubs') : card));
    for (const answer of ['higher', 'lower'] as const) {
      const state = play(flower('souka', tie), ['even', 'black', answer]);
      expect(state.lastMessage).toContain('Joueur 1 boit 3 gorgées.');
      expect(play(flower('india', tie), ['even', 'black', answer]).lastMessage).toContain('0 gorgée');
    }
  });

  it('passes to the next player only after 7 cards, and keeps every score', () => {
    const middle = play(flower('souka'), RIGHT.slice(0, 6));
    expect(nextFlowerPlayer(middle)).toBe(middle);
    expect(answerFlower(middle, 'red')).toBe(middle);
    let state = play(middle, ['present']);
    expect(getFlowerAnswers(state)).toEqual([]);
    state = nextFlowerPlayer(state);
    expect(getCardPlayers(state).turn).toBe(1);
    expect(getCardPlayers(state).scores[0]?.given).toBe(34);
    expect(state.slots.every((slot) => !slot.faceUp)).toBe(true);
    expect(getCardPlayers({ ...state, players: { ...getCardPlayers(state), turn: 2 } }).turn).toBe(2);
    expect(getCardPlayers(setCardPlayerCount(state, 2)).scores).toHaveLength(2);
  });
});

describe('Le dealeur : le téléphone est le croupier', () => {
  function dealer(difficulty: DifficultyLevel, card: TabletopCard): CardTabletopState {
    return {
      ...createCardTabletopState('le-dealeur', difficulty),
      secretCard: { card, revealed: false },
      drawPile: DECK.filter((entry) => entry.id !== card.id),
    };
  }

  it('gives 10 then 5 sips, with a hint that narrows the choices', () => {
    expect(guessDealerCard(dealer('souka', c('10')), '10').guessOutcome).toEqual({
      kind: 'win',
      sips: 10,
    });
    let state = guessDealerCard(dealer('souka', c('10')), '7');
    expect(state.dealerHint).toEqual({ rank: '7', direction: 'plus' });
    expect(state.secretCard?.revealed).toBe(false);
    expect(getDealerChoices(state)).toEqual(['8', '9', '10', 'V', 'D', 'R', 'A']);
    state = guessDealerCard(state, '10');
    expect(state.guessOutcome).toEqual({ kind: 'win', sips: 5 });
  });

  it('makes the player drink the gap after a second miss, then resets', () => {
    let state = guessDealerCard(guessDealerCard(dealer('india', c('10')), '7'), 'R');
    expect(state.guessOutcome).toEqual({ kind: 'lose', sips: 3 });
    state = drawSecretDealerCard(state);
    expect(state.guessOutcome).toBeNull();
    expect(state.dealerHint).toBeNull();
  });

  it('doubles the value when closing a rank, except in souka', () => {
    const last = (level: DifficultyLevel) => {
      const state = dealer(level, c('4'));
      return guessDealerCard(
        { ...state, drawPile: state.drawPile.filter((entry) => entry.rank !== '4') },
        '4',
      ).guessOutcome?.sips;
    };
    expect(last('souka')).toBe(10);
    expect(last('india')).toBe(8);
    expect(last('nico')).toBe(8);
  });
});

describe('La gay-guerre : qui boit combien', () => {
  function duel(difficulty: DifficultyLevel, a: TabletopCard, b: TabletopCard, next: TabletopCard[] = []) {
    return {
      ...createCardTabletopState('la-gay-guerre', difficulty),
      duel: { cardA: a, cardB: b, revealed: false },
      drawPile: next,
      discardPile: [],
    } satisfies CardTabletopState;
  }

  it('uses the loss streak, the gap or the highest card', () => {
    const first = playDuelRound(duel('souka', c('5'), c('9'), [c('2'), c('3')]));
    expect(first.lastMessage).toContain('Joueur 1 boit 2 gorgées');
    expect(playDuelRound(first).lastMessage).toContain('Joueur 1 boit 3 gorgées');
    expect(playDuelRound(duel('india', c('9'), c('5'))).lastMessage).toContain('Joueur 2 boit 4');
    expect(playDuelRound(duel('nico', c('9'), c('5'))).lastMessage).toContain('Joueur 2 boit 9');
  });

  it('puts a cul sec at stake on a tie, taken by the next loser', () => {
    const tie = playDuelRound(duel('india', c('9'), c('9', 'hearts'), [c('2'), c('3')]));
    expect(tie.duelSeries?.culSecAtStake).toBe(true);
    const next = playDuelRound(tie);
    expect(next.lastMessage).toContain('Joueur 1 perd la bataille');
    expect(next.duelSeries?.culSecAtStake).toBe(false);
  });

  it('drops the cul sec at stake when the difficulty changes', () => {
    const tie = playDuelRound(duel('india', c('9'), c('9', 'hearts'), [c('2'), c('3')]));
    const souka = playDuelRound(setCardTabletopDifficulty(tie, 'souka'));
    expect(souka.lastMessage).toContain('Joueur 1 boit 2 gorgées');
  });
});

describe('Tours et gorgées par joueur', () => {
  const at = (state: CardTabletopState) => getCardPlayers(state);

  it('autobus: a miss keeps the turn, 4 out of 4 passes it', () => {
    const base = setCardPlayerCount(createCardTabletopState('l-autobus', 'india'), 3);
    const cards = [c('5', 'hearts'), c('9'), c('7'), c('R', 'clubs')];
    const bus = { ...base, slots: base.slots.map((slot, i) => ({ ...slot, card: cards[i]! })) };
    const missed = answerAutobus(bus, 'black');
    expect(missed.lastMessage).toContain('Joueur 1 boit 2 gorgées');
    expect(at(redealBoard(missed))).toMatchObject({ turn: 0, scores: [{ drunk: 2 }, {}, {}] });
    const won = (['red', 'higher', 'between', 'clubs'] as const).reduce(answerAutobus, bus);
    expect(at(redealBoard(won)).turn).toBe(1);
    // Mélanger ne touche ni à la table, ni au tour, ni aux scores : seules pioche et défausse bougent.
    const used = { ...missed, discardPile: missed.drawPile.slice(0, 5), drawPile: missed.drawPile.slice(5) };
    const mixed = reshuffleDrawPile(used);
    expect(mixed).toMatchObject({ slots: used.slots, piles: used.piles, players: used.players, guessOutcome: used.guessOutcome });
    expect(reshuffleDrawPile(mixed).lastMessage).toBe(`${missed.lastMessage} Pioche remélangée.`);
    expect(mixed.discardPile).toHaveLength(0);
    expect(mixed.drawPile.map((card) => card.id).sort()).toEqual(missed.drawPile.map((card) => card.id).sort());
  });

  it('purple: the drinker replays, passing hands the pile over', () => {
    const tie = playPileCalls(pile('india', c('5'), [c('5', 'hearts')]), ['higher']);
    expect(at(clearPile(tie, 0))).toMatchObject({ turn: 0, scores: [{ culSecs: 1 }, {}] });
    let state: CardTabletopState = pile('india', c('5'), [c('8'), c('9'), c('10')]);
    state = passPileTurn(playPileCalls(state, ['higher', 'higher', 'higher']));
    expect(at(state).turn).toBe(1);
    state = playPileCalls({ ...state, drawPile: [c('2')] }, ['higher']);
    expect(at(state).scores[1]?.drunk).toBe(5);
    expect(state.lastMessage).toContain('Joueur 2 boit 5 gorgées');
  });

  it('dealeur: one card each, and the ace can be low for the whole game', () => {
    const start: CardTabletopState = {
      ...createCardTabletopState('le-dealeur', 'souka'),
      secretCard: { card: c('A'), revealed: false },
      drawPile: DECK.filter((entry) => entry.id !== c('A').id),
    };
    const low = guessDealerCard(setDealerAce(start, 'low'), '3');
    expect(low.dealerHint?.direction).toBe('moins');
    expect(getDealerChoices(low)).toEqual(['2', 'A']);
    expect(setDealerAce(low, 'high')).toBe(low);
    const missed = guessDealerCard(low, '2');
    expect(at(missed).scores[0]?.drunk).toBe(1);
    const next = drawSecretDealerCard(missed);
    expect(at(next).turn).toBe(1);
    expect(at(drawSecretDealerCard(next)).turn).toBe(1);
    expect(guessDealerCard(start, '3').dealerHint?.direction).toBe('plus');
    // Carte cachée : pas de mélange, sinon la fermeture ×2 changerait en plein tour.
    expect(reshuffleDrawPile(start)).toBe(start);
    expect(reshuffleDrawPile(missed)).not.toBe(missed);
  });

  it('désert: one pyramid each', () => {
    const base = createCardTabletopState('traversee-du-desert', 'souka');
    const slots = base.slots.map((slot) => ({ ...slot, card: c('R') }));
    const fallen = climbDesert({ ...base, slots }, 'pyr-1-1');
    expect(fallen.lastMessage).toContain('Joueur 1 boit 1 gorgée');
    expect(at(redealBoard(fallen))).toMatchObject({ turn: 1, scores: [{ drunk: 1 }, {}] });
    expect(at(redealBoard(base)).turn).toBe(0);
  });

  it('plus ou moins cartes: a miss scores and keeps the turn', () => {
    const base = createCardTabletopState('plus-ou-moins-version-cartes', 'india');
    const three = { ...base, piles: [[c('5')], [c('6')], [c('7')]], drawPile: [c('2'), c('10')] };
    const missed = playThreePilesCall(three, 0, 'top', 'higher');
    expect(at(missed)).toMatchObject({ turn: 0, scores: [{ drunk: 2 }, {}] });
    expect(missed.lastMessage).toContain('Joueur 1 boit 2 gorgées');
    expect(at(passPileTurn({ ...missed, streak: 3 })).turn).toBe(1);
  });
});
