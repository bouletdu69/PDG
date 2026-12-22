import { describe, expect, it } from 'vitest';
import { CATALOG_GAMES } from '../catalog/games.js';
import {
  TABLETOP_GAME_SLUGS,
  clearPile,
  clearSecretHandToDiscard,
  createCardTabletopState,
  createDiceTabletopState,
  createStandard52Deck,
  createTarot78Deck,
  dealDuelPair,
  discardFromSecretHand,
  discardSlotCard,
  drawHorseCard,
  drawSecretDealerCard,
  drawTarotTrump,
  drawToFreeTable,
  drawToPile,
  drawToSecretHand,
  evaluate421,
  evaluateJeuDuDe,
  evaluatePlusMoinsDice,
  evaluateQuintuplo,
  evaluateSimultaneousDice,
  flipBoardSlot,
  getRemainingRankCounts,
  getTabletopCtaLabel,
  getTabletopPreset,
  getTarotPotTotal,
  isTabletopGameSlug,
  resetHorsesRace,
  resetTarotPot,
  revealDuelPair,
  revealHorseMilestone,
  revealSecretDealerCard,
  rollTabletopDice,
  setDiceTabletopDifficulty,
  setTabletopCupHidden,
  setTabletopDiceCount,
  shuffleTabletopCards,
  stepBackHorse,
  toggleTabletopDieLock,
} from './tabletop.js';

function createSeqRng(values: readonly number[]): () => number {
  let idx = 0;
  return () => {
    const val = values[idx % values.length] ?? 0;
    idx += 1;
    return val;
  };
}

describe('tabletop registry & catalog alignment', () => {
  it('matches every non-E03 non-Le99 non-oral catalog game exactly (18 slugs)', () => {
    const e03Slugs = new Set([
      'kinito',
      'precho',
      'finito',
      'jeu-des-duels',
      'chiffou-doigts',
      'chifoudoigt-v2',
      'wizz-wazz-wouzz',
    ]);
    const oralSlugs = new Set([
      'qui-veut-des-gros-nichons',
      'jeu-du-regard',
      'jeu-de-la-culture-g',
    ]);

    const expected = CATALOG_GAMES.filter(
      (game) => !e03Slugs.has(game.slug) && !oralSlugs.has(game.slug) && game.slug !== 'le-99',
    )
      .map((game) => game.slug)
      .sort();

    expect(TABLETOP_GAME_SLUGS).toHaveLength(18);
    expect([...TABLETOP_GAME_SLUGS].sort()).toEqual(expected);
    expect(isTabletopGameSlug('le-podeck')).toBe(false);

    for (const slug of TABLETOP_GAME_SLUGS) {
      expect(isTabletopGameSlug(slug)).toBe(true);
      const entry = CATALOG_GAMES.find((g) => g.slug === slug);
      expect(entry?.mode).toBe('jouable_local');
      expect(entry?.playable).toBe(true);
    }

    expect(isTabletopGameSlug('kinito')).toBe(false);
    expect(isTabletopGameSlug('le-99')).toBe(false);
    expect(isTabletopGameSlug('toString')).toBe(false);
    expect(isTabletopGameSlug('__proto__')).toBe(false);
  });

  it('returns the right French CTA label by material kind', () => {
    expect(getTabletopCtaLabel('le-quintuplo')).toBe('Jouer avec les dés');
    expect(getTabletopCtaLabel('421')).toBe('Jouer avec les dés');
    expect(getTabletopCtaLabel('la-fleure')).toBe('Jouer avec les cartes');
    expect(getTabletopCtaLabel('le-rato')).toBe('Jouer avec le tarot');
  });
});

describe('tabletop dice engine & evaluators', () => {
  it('rolls unlocked dice, respects locks, auto-resets when all locked, and clamps count', () => {
    let state = createDiceTabletopState('le-quintuplo', 'india');
    expect(state.diceCount).toBe(5);
    expect(state.cupHidden).toBe(true);

    // Deterministic roll: 1, 2, 3, 4, 5
    state = rollTabletopDice(state, createSeqRng([0.0, 0.2, 0.4, 0.6, 0.8]));
    expect(state.values).toEqual([1, 2, 3, 4, 5]);
    expect(state.hasRolled).toBe(true);
    expect(state.rollCount).toBe(1);

    // Lock first 3 dice, reroll last 2 -> 6, 6
    state = toggleTabletopDieLock(state, 0);
    state = toggleTabletopDieLock(state, 1);
    state = toggleTabletopDieLock(state, 2);
    state = rollTabletopDice(state, createSeqRng([0.99, 0.99]));
    expect(state.values).toEqual([1, 2, 3, 6, 6]);
    expect(state.previousTotal).toBe(15);

    // Lock remaining dice -> all locked triggers full reroll & clears locks
    state = toggleTabletopDieLock(state, 3);
    state = toggleTabletopDieLock(state, 4);
    state = rollTabletopDice(state, createSeqRng([0.5]));
    expect(state.values).toEqual([4, 4, 4, 4, 4]);
    expect(state.locked.every((f) => !f)).toBe(true);

    state = setTabletopCupHidden(state, false);
    expect(state.cupHidden).toBe(false);

    state = setTabletopDiceCount(state, 99);
    expect(state.diceCount).toBe(6);
  });

  it('switches default dice count on Plus ou moins version dés when toggling Nico', () => {
    let state = createDiceTabletopState('plus-ou-moins-version-des', 'india');
    expect(state.diceCount).toBe(2);
    state = setDiceTabletopDifficulty(state, 'nico');
    expect(state.diceCount).toBe(3);
    state = setDiceTabletopDifficulty(state, 'souka');
    expect(state.diceCount).toBe(2);
  });

  it('evaluates Quintuplo, 421, Plus/Moins, Simultaneous and Jeu du dé accurately', () => {
    expect(evaluateQuintuplo([6, 6, 6, 6, 6], 'souka').label).toBe('Quinte de 6');
    expect(evaluateQuintuplo([6, 6, 6, 6, 6], 'india').sipsLabel).toBe('20 gorgées');
    expect(evaluateQuintuplo([4, 4, 4, 4, 2], 'souka').label).toBe('Carré de 4');
    expect(evaluateQuintuplo([2, 3, 4, 5, 6], 'india').label).toBe('Suite (2–6)');
    expect(evaluateQuintuplo([5, 5, 5, 2, 2], 'nico').label).toBe('Full (5 par 2)');
    expect(evaluateQuintuplo([3, 3, 3, 1, 4], 'souka').label).toBe('Brelan de 3');
    expect(evaluateQuintuplo([6, 6, 2, 2, 1], 'souka').label).toBe('2 paires (6 et 2)');
    expect(evaluateQuintuplo([4, 4, 1, 2, 3], 'souka').label).toBe('Paire de 4');
    expect(evaluateQuintuplo([1, 2, 4, 5, 6], 'souka').label).toBe('Dé haut : 6');

    expect(evaluate421([1, 4, 2], 'souka')).toMatchObject({ label: '421 !', sipsLabel: '7 gorgées' });
    expect(evaluate421([2, 4, 1], 'india').sipsLabel).toBe('Cul sec !');
    expect(evaluate421([5, 5, 5], 'souka').label).toBe('Brelan de 5');
    expect(evaluate421([3, 5, 4], 'india').label).toBe('Suite (3-4-5)');
    expect(evaluate421([6, 6, 2], 'souka').label).toBe('Paire de 6 (6-6-2)');
    expect(evaluate421([6, 4, 2], 'india').label).toBe('Chiffre : 6-4-2');

    expect(evaluateJeuDuDe(1)).toBe('Voisin de droite boit');
    expect(evaluateJeuDuDe(4)).toBe('Tu distribues 5 gorgées');
    expect(evaluateJeuDuDe(6)).toBe('Tout le monde boit');

    expect(evaluatePlusMoinsDice([3, 3], 4)).toMatchObject({
      total: 6,
      diff: 2,
      isPair: true,
      isTie: false,
      direction: 'plus',
    });
    expect(evaluatePlusMoinsDice([2, 5], 7)).toMatchObject({ isTie: true, diff: 0, direction: 'egal' });

    expect(evaluateSimultaneousDice([1, 6, 6, 3])).toMatchObject({
      min: 1,
      max: 6,
      diff: 5,
      minIndices: [0],
      maxIndices: [1, 2],
      allSame: false,
      hasOneAndSix: true,
      sixCount: 2,
    });
    expect(evaluateSimultaneousDice([4, 4, 4]).allSame).toBe(true);
  });
});

describe('tabletop card & tarot engine', () => {
  it('creates unique 52-card and 78-card tarot decks and shuffles deterministically', () => {
    const deck52 = createStandard52Deck();
    expect(deck52).toHaveLength(52);
    expect(new Set(deck52.map((c) => c.id)).size).toBe(52);

    const deck78 = createTarot78Deck();
    expect(deck78).toHaveLength(78);
    expect(new Set(deck78.map((c) => c.id)).size).toBe(78);
    expect(deck78.filter((c) => c.suit === 'trump')).toHaveLength(21);
    expect(deck78.filter((c) => c.suit === 'excuse')).toHaveLength(1);
    expect(deck78.filter((c) => c.suit !== 'trump' && c.suit !== 'excuse')).toHaveLength(56);

    const s1 = shuffleTabletopCards(deck52, createSeqRng([0.1, 0.7, 0.3, 0.9]));
    const s2 = shuffleTabletopCards(deck52, createSeqRng([0.1, 0.7, 0.3, 0.9]));
    expect(s1.map((c) => c.id)).toEqual(s2.map((c) => c.id));
  });

  it('initializes flower, autobus, ligne_verte and pyramid layouts with expected slot counts', () => {
    const flower = createCardTabletopState('la-fleure', 'souka', createSeqRng([0.2]));
    expect(flower.slots).toHaveLength(7);
    expect(flower.drawPile).toHaveLength(45);
    const flipped = flipBoardSlot(flower, flower.slots[0]!.id);
    expect(flipped.slots[0]!.faceUp).toBe(true);

    const autobus = createCardTabletopState('l-autobus', 'india', createSeqRng([0.3]));
    expect(autobus.slots).toHaveLength(4);
    expect(autobus.drawPile).toHaveLength(48);

    const lv = createCardTabletopState('ligne-verte', 'nico', createSeqRng([0.4]));
    expect(lv.slots).toHaveLength(10);
    expect(lv.drawPile).toHaveLength(42);

    const pyr = createCardTabletopState('traversee-du-desert', 'india', createSeqRng([0.5]));
    expect(pyr.slots).toHaveLength(10);
    expect(pyr.drawPile).toHaveLength(42);
    expect(getTabletopPreset('traversee-du-desert')).toMatchObject({ flagHeads: true });
  });

  it('handles Jeu des chevaux with 4 Valets removed, 5 milestones and 43 draw cards', () => {
    let state = createCardTabletopState('jeu-des-chevaux', 'india', createSeqRng([0.1]));
    expect(state.drawPile).toHaveLength(43);
    expect(state.horses?.milestones).toHaveLength(5);
    expect(state.drawPile.some((c) => c.rank === 'V')).toBe(false);
    expect(state.horses?.milestones.some((m) => m.card.rank === 'V')).toBe(false);

    state = drawHorseCard(state, createSeqRng([0.2]));
    expect(state.horses?.lastDrawnCard).not.toBeNull();
    expect(state.drawPile).toHaveLength(42);

    state = revealHorseMilestone(state, 5);
    expect(state.horses?.milestones.find((m) => m.step === 5)?.revealed).toBe(true);

    const suitWithPos = (['hearts', 'diamonds', 'spades', 'clubs'] as const).find(
      (s) => (state.horses?.positions[s] ?? 0) > 0,
    );
    if (suitWithPos) {
      const before = state.horses!.positions[suitWithPos];
      state = stepBackHorse(state, suitWithPos);
      expect(state.horses!.positions[suitWithPos]).toBe(before - 1);
    }

    state = resetHorsesRace(state, createSeqRng([0.3]));
    expect(state.drawPile).toHaveLength(43);
    expect(state.horses?.positions).toEqual({ hearts: 0, diamonds: 0, spades: 0, clubs: 0 });
  });

  it('handles duel, single pile, three piles, auto-reshuffle and secret dealer card', () => {
    let duel = createCardTabletopState('la-gay-guerre', 'souka', createSeqRng([0.1]));
    duel = revealDuelPair(duel);
    expect(duel.duel?.revealed).toBe(true);
    duel = dealDuelPair(duel, createSeqRng([0.2]));
    expect(duel.duel?.revealed).toBe(false);
    expect(duel.discardPile).toHaveLength(2);

    let pile = createCardTabletopState('plu-ou-moin', 'india', createSeqRng([0.1]));
    expect(pile.piles[0]).toHaveLength(1);
    for (let i = 0; i < 60; i += 1) {
      pile = drawToPile(pile, 0, createSeqRng([0.3]));
      if (pile.piles[0]!.length > 5) {
        pile = clearPile(pile, 0, createSeqRng([0.4]));
      }
    }
    expect(pile.piles[0]!.length).toBeGreaterThanOrEqual(1);

    let three = createCardTabletopState('plus-ou-moins-version-cartes', 'souka', createSeqRng([0.1]));
    expect(three.piles).toHaveLength(3);
    three = drawToPile(three, 1, createSeqRng([0.2]));
    expect(three.piles[1]).toHaveLength(2);
    three = clearPile(three, 1, createSeqRng([0.3]));
    expect(three.piles[1]).toHaveLength(1);

    let dealer = createCardTabletopState('le-dealeur', 'india', createSeqRng([0.1]));
    const countsBefore = getRemainingRankCounts(dealer);
    const totalRemainingBefore = Object.values(countsBefore).reduce((s, n) => s + n, 0);
    expect(totalRemainingBefore).toBe(52);
    dealer = revealSecretDealerCard(dealer);
    expect(dealer.secretCard?.revealed).toBe(true);
    dealer = drawSecretDealerCard(dealer, createSeqRng([0.5]));
    expect(dealer.secretCard?.revealed).toBe(false);
  });

  it('handles free table, secret hands and Tarot 78 trumps without duplicate card IDs', () => {
    let dutch = createCardTabletopState('dutch', 'souka', createSeqRng([0.1]));
    dutch = drawToFreeTable(dutch, true, createSeqRng([0.2]));
    dutch = drawToSecretHand(dutch, 4, createSeqRng([0.3]));
    expect(dutch.slots).toHaveLength(1);
    expect(dutch.secretHand).toHaveLength(4);
    dutch = discardSlotCard(dutch, dutch.slots[0]!.id);
    dutch = discardFromSecretHand(dutch, dutch.secretHand[0]!.id);
    dutch = clearSecretHandToDiscard(dutch);
    expect(dutch.secretHand).toHaveLength(0);
    expect(dutch.discardPile).toHaveLength(5);

    let rato = createCardTabletopState('le-rato', 'unique', createSeqRng([0.15]));
    expect(rato.drawPile).toHaveLength(78);
    rato = drawTarotTrump(rato, createSeqRng([0.2]));
    rato = drawTarotTrump(rato, createSeqRng([0.3]));
    rato = drawToSecretHand(rato, 3, createSeqRng([0.4]));
    expect(rato.tarotPot).toHaveLength(2);
    expect(rato.tarotPot.every((c) => c.suit === 'trump')).toBe(true);
    expect(getTarotPotTotal(rato)).toBe(
      rato.tarotPot.reduce((sum, c) => sum + c.numericValue, 0),
    );
    const allIds = [
      ...rato.drawPile,
      ...rato.discardPile,
      ...rato.tarotPot,
      ...rato.secretHand,
    ].map((c) => c.id);
    expect(allIds).toHaveLength(78);
    expect(new Set(allIds).size).toBe(78);

    rato = resetTarotPot(rato);
    expect(rato.tarotPot).toHaveLength(0);
    expect(rato.discardPile).toHaveLength(2);
  });
});
