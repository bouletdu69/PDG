import { describe, expect, it } from 'vitest';
import {
  ALL_KINITO_SCORES_ORDERED,
  E03_TEXTS,
  announceKinito,
  attemptBlindKinito,
  peekKinitoRoll,
  attemptKinito,
  believeKinito,
  challengeDuelsTarget,
  challengeKinito,
  clearWizzAnimals,
  compareKinitoScores,
  concedeKinito,
  continueAfterKinitoReversal,
  createChiffouState,
  createDuelsState,
  createFinitoState,
  createKinitoState,
  createPrechoState,
  createWizzState,
  distributeFinitoKinito,
  evaluateDuelsRoll,
  finishChiffouGame,
  finishDuelsGame,
  finishFinitoGame,
  finishKinitoGame,
  finishPrechoGame,
  finishWizzGame,
  getE03Text,
  getFinitoCurrentPlayerIndex,
  getKinitoRank,
  getKinitoSipPenalty,
  getLegalKinitoAnnouncements,
  getPrechoDiceCount,
  getValidDuelsTargets,
  getWizzPenalty,
  isKinitoScore,
  isPairScore,
  isValidKinitoScore,
  isWizzFirstTurn,
  nextDuelsRound,
  nextFinitoRound,
  nextKinitoRound,
  normalizeKinitoScore,
  playWazz,
  playWizz,
  playWouzz,
  recordWizzAnimal,
  recordWizzFault,
  resetWizzRound,
  rollChiffouDice,
  rollDie,
  rollDieSides,
  rollDuelsTurn,
  rollFinitoTurn,
  rollKinitoCup,
  rollPrechoTurn,
  rollTwoDice,
  setChiffouDifficulty,
  setDuelsDifficulty,
  setDuelsPlayerCount,
  setFinitoDifficulty,
  setFinitoPlayerCount,
  setKinitoPlayerCount,
  showKinitoReversal,
  setPrechoDifficulty,
  setPrechoPlayerCount,
  setWizzDifficulty,
  setWizzPlayerCount,
  toggleDuelsPlayerDrinking,
  triggerPrechoWeirdFigure,
  type Rng,
} from './index.js';

function createSequenceRng(samples: readonly number[]): Rng {
  let cursor = 0;
  return () => {
    const value = samples[cursor % samples.length] ?? 0;
    cursor += 1;
    return value;
  };
}

/** Retourne un échantillon `[0, 1)` produisant exactement la face `value` (1..6). */
function dieSample(value: 1 | 2 | 3 | 4 | 5 | 6): number {
  return (value - 1) / 6 + 0.01;
}

/** `rollCapsule` renvoie `'up'` pour `< 0.5` et `'down'` pour `>= 0.5`. */
function capsuleSample(face: 'up' | 'down'): number {
  return face === 'up' ? 0.1 : 0.9;
}

describe('dice & Kinito hierarchy (shared E03)', () => {
  it('bounds die rolls to 1..6 even for extreme RNG outputs', () => {
    expect(rollDie(() => -1)).toBe(1);
    expect(rollDie(() => 0)).toBe(1);
    expect(rollDie(() => 1)).toBe(6);
    expect(rollDie(() => Number.NaN)).toBe(1);
    expect(rollTwoDice(createSequenceRng([dieSample(2), dieSample(5)]))).toEqual({
      die1: 2,
      die2: 5,
      score: 52,
    });
  });

  it('orders all 21 Kinito scores strictly: normals < pairs < Kinito (21, 65)', () => {
    expect(ALL_KINITO_SCORES_ORDERED).toHaveLength(21);
    expect(normalizeKinitoScore(1, 2)).toBe(21);
    expect(normalizeKinitoScore(5, 6)).toBe(65);
    expect(isKinitoScore(21)).toBe(true);
    expect(isKinitoScore(65)).toBe(true);
    expect(isKinitoScore(51)).toBe(false);
    expect(isPairScore(44)).toBe(true);
    expect(isPairScore(54)).toBe(false);
    expect(isValidKinitoScore(99)).toBe(false);

    expect(compareKinitoScores(31, 64)).toBeLessThan(0);
    expect(compareKinitoScores(64, 11)).toBeLessThan(0);
    expect(compareKinitoScores(11, 66)).toBeLessThan(0);
    expect(compareKinitoScores(66, 21)).toBeLessThan(0);
    expect(compareKinitoScores(66, 65)).toBeLessThan(0);
    expect(compareKinitoScores(21, 65)).toBe(0);
    expect(getKinitoRank(21)).toBe(getKinitoRank(65));

    expect(() => getKinitoRank(99)).toThrow(RangeError);
    expect(() => getKinitoSipPenalty(12)).toThrow(RangeError);
  });

  it('computes Kinito sip penalties: 1 normal, pair value, cul sec on Kinito', () => {
    expect(getKinitoSipPenalty(54)).toEqual({ kind: 'sips', count: 1, reason: 'normal' });
    expect(getKinitoSipPenalty(44)).toEqual({ kind: 'sips', count: 4, reason: 'pair' });
    expect(getKinitoSipPenalty(66)).toEqual({ kind: 'sips', count: 6, reason: 'pair' });
    expect(getKinitoSipPenalty(21)).toEqual({ kind: 'cul_sec', reason: 'kinito' });
    expect(getKinitoSipPenalty(65)).toEqual({ kind: 'cul_sec', reason: 'kinito' });
  });
});

describe('Kinito engine (E03-REQ-02)', () => {
  const dice = (a: 1 | 2 | 3 | 4 | 5 | 6, b: 1 | 2 | 3 | 4 | 5 | 6) =>
    createSequenceRng([dieSample(a), dieSample(b)]);

  it('51 must be shown: direction flips and the previous player restarts from zero', () => {
    let state = createKinitoState({ playerCount: 4 });
    state = announceKinito(rollKinitoCup(state, dice(4, 3)), 43);
    state = believeKinito(state, dice(5, 1)); // Joueur 2 fait 51
    expect(announceKinito(state, 54)).toBe(state);
    expect(attemptKinito(state, 5)).toBe(state);
    state = showKinitoReversal(state);
    expect(state).toMatchObject({ phase: 'reversal', direction: -1, announcerIndex: 1, receiverIndex: 0 });
    state = continueAfterKinitoReversal(state);
    expect(state).toMatchObject({
      phase: 'ready', announcerIndex: 0, receiverIndex: 3, previousAnnouncement: null, currentRoll: null,
    });
    expect(state.playerStats.every((entry) => entry.sips === 0 && entry.culSec === 0)).toBe(true);
    // Un second 51 remet le sens de départ.
    state = continueAfterKinitoReversal(showKinitoReversal(rollKinitoCup(state, dice(1, 5))));
    expect(state).toMatchObject({ direction: 1, announcerIndex: 1, receiverIndex: 2 });
  });

  it('51 can be neither announced nor shown when it was not rolled', () => {
    const state = rollKinitoCup(createKinitoState({ playerCount: 3 }), dice(3, 1));
    expect(getLegalKinitoAnnouncements(null)).not.toContain(51);
    expect(getLegalKinitoAnnouncements(43)).not.toContain(51);
    expect(announceKinito(state, 51)).toBe(state);
    expect(showKinitoReversal(state)).toBe(state);
  });

  it('isolates a Kinito die, rerolls the other blind and lets the next player decide', () => {
    const rolled = rollKinitoCup(createKinitoState({ playerCount: 3 }), dice(4, 2));
    expect(attemptKinito(rolled, 4)).toBe(rolled); // 4 ne compose pas un Kinito
    expect(attemptKinito(rolled, 1)).toBe(rolled); // pas dans le gobelet

    const hit = attemptKinito(rolled, 2, createSequenceRng([dieSample(1)]));
    expect(hit).toMatchObject({ phase: 'announced', announcedScore: 21, isolatedDie: 2 });
    expect(challengeKinito(hit).lastResolution).toMatchObject({ kind: 'honest', loserIndex: 1 });

    const miss = challengeKinito(attemptKinito(rolled, 2, createSequenceRng([dieSample(6)])));
    expect(miss.lastResolution).toMatchObject({ kind: 'bluff', loserIndex: 0 });
    expect(miss.playerStats[0]).toEqual({ sips: 0, culSec: 1 });

    // 1 gardé, 5 à l'aveugle : le Kinito s'annule, chacun boit 1 et le sens change.
    const oneKept = attemptKinito(
      rollKinitoCup(createKinitoState({ playerCount: 3 }), dice(4, 1)),
      1,
      createSequenceRng([dieSample(5)]),
    );
    const cancelled = challengeKinito(oneKept);
    expect(cancelled).toMatchObject({ phase: 'reversal', direction: -1, receiverIndex: 2, lastResolution: null });
    expect(cancelled.playerStats).toEqual(Array.from({ length: 3 }, () => ({ sips: 1, culSec: 0 })));
    expect(continueAfterKinitoReversal(cancelled)).toMatchObject({
      phase: 'ready', announcerIndex: 2, receiverIndex: 1, isolatedDie: null, previousAnnouncement: null,
    });

    const believed = believeKinito(hit, dice(3, 3));
    expect(believed).toMatchObject({ isolatedDie: null, previousAnnouncement: 21 });
    expect(getLegalKinitoAnnouncements(21)).toEqual([21, 65]);
  });

  it('rerolls both dice blind at any moment and always announces a Kinito', () => {
    const ready = createKinitoState({ playerCount: 3 });
    const hit = attemptBlindKinito(ready, dice(5, 6));
    expect(hit).toMatchObject({ phase: 'announced', announcedScore: 21, blindKinito: true });
    expect(attemptBlindKinito(hit)).toBe(hit);
    // 65 vaut 21 : le Kinito est réussi.
    expect(challengeKinito(hit).lastResolution).toMatchObject({ kind: 'honest', loserIndex: 1 });

    const miss = challengeKinito(attemptBlindKinito(ready, dice(6, 6)));
    expect(miss.lastResolution).toMatchObject({ kind: 'bluff', loserIndex: 0 });
    expect(miss.playerStats[0]).toEqual({ sips: 0, culSec: 1 });
    expect(nextKinitoRound(miss).blindKinito).toBe(false);

    // Le suivant croit, puis continue lui aussi sur un Kinito à l'aveugle.
    const believed = believeKinito(hit, dice(3, 3));
    expect(believed).toMatchObject({ blindKinito: false, previousAnnouncement: 21, announcerIndex: 1 });
    const again = attemptBlindKinito(believed, dice(1, 5));
    expect(again).toMatchObject({ phase: 'announced', receiverIndex: 2, blindKinito: true });

    // 51 soulevé : Kinito annulé, chacun boit 1 et le sens change.
    const cancelled = challengeKinito(again);
    expect(cancelled).toMatchObject({ phase: 'reversal', direction: -1, receiverIndex: 0 });
    expect(cancelled.playerStats.every((entry) => entry.sips === 1 && entry.culSec === 0)).toBe(true);
    expect(continueAfterKinitoReversal(cancelled).blindKinito).toBe(false);
  });

  it('a 51 already seen cannot be rerolled blind, an unseen one can', () => {
    const unseen = rollKinitoCup(createKinitoState({ playerCount: 3 }), dice(5, 1));
    expect(attemptBlindKinito(unseen, dice(2, 1)).phase).toBe('announced');
    const seen = peekKinitoRoll(unseen);
    expect(attemptBlindKinito(seen, dice(2, 1))).toBe(seen);
    const believed = believeKinito(attemptBlindKinito(unseen, dice(2, 1)), dice(3, 3));
    expect(believed.hasPeeked).toBe(false);
  });

  it('handles honest announcement challenge (doubter drinks)', () => {
    let state = createKinitoState({ playerCount: 3 });
    expect(state.difficulty).toBe('unique');
    expect(state.phase).toBe('ready');

    // Lancer réel : 4 et 4 = paire de 4 (44)
    state = rollKinitoCup(state, createSequenceRng([dieSample(4), dieSample(4)]));
    expect(state.phase).toBe('secret_roll');
    expect(state.currentRoll?.score).toBe(44);

    // Score invalide ignoré sans crash
    expect(announceKinito(state, 99)).toBe(state);

    state = announceKinito(state, 44);
    expect(state.phase).toBe('announced');

    state = challengeKinito(state);
    expect(state.phase).toBe('revealed');
    expect(state.lastResolution?.kind).toBe('honest');
    expect(state.lastResolution?.loserIndex).toBe(1);
    expect(state.lastResolution?.penalty).toEqual({ kind: 'sips', count: 4, reason: 'pair' });
    expect(state.playerStats[1]).toEqual({ sips: 4, culSec: 0 });

    state = nextKinitoRound(state);
    expect(state.roundNumber).toBe(2);
    expect(state.phase).toBe('ready');
    expect(state.announcerIndex).toBe(1);
  });

  it('handles bluff challenge (announcer drinks)', () => {
    let state = createKinitoState({ playerCount: 2 });
    state = rollKinitoCup(state, createSequenceRng([dieSample(3), dieSample(1)])); // 31
    state = announceKinito(state, 65); // Bluff Kinito !
    state = challengeKinito(state);

    expect(state.phase).toBe('revealed');
    expect(state.lastResolution?.kind).toBe('bluff');
    expect(state.lastResolution?.loserIndex).toBe(0);
    expect(state.lastResolution?.penalty).toEqual({ kind: 'cul_sec', reason: 'kinito' });
    expect(state.playerStats[0]).toEqual({ sips: 0, culSec: 1 });
  });

  it('passes turn on believe, detects faute when announcing <= previous non-Kinito, and supports Kinito concede', () => {
    let state = createKinitoState({ playerCount: 3 });
    state = rollKinitoCup(state, createSequenceRng([dieSample(5), dieSample(4)])); // 54
    state = announceKinito(state, 54);
    expect(getLegalKinitoAnnouncements(54)).toContain(54);
    expect(getLegalKinitoAnnouncements(54)).not.toContain(53);
    expect(getLegalKinitoAnnouncements(54)).toContain(61);

    // Joueur 1 croit et relance 32
    state = believeKinito(state, createSequenceRng([dieSample(3), dieSample(2)]));
    expect(state.phase).toBe('secret_roll');
    expect(state.announcerIndex).toBe(1);
    expect(state.receiverIndex).toBe(2);
    expect(state.previousAnnouncement).toBe(54);

    // Faute de jeu : annoncer 43 (< 54) -> cul sec pour joueur 1
    state = announceKinito(state, 43);
    expect(state.phase).toBe('revealed');
    expect(state.lastResolution?.kind).toBe('faute');
    expect(state.lastResolution?.loserIndex).toBe(1);
    expect(state.lastResolution?.penalty).toEqual({ kind: 'cul_sec', reason: 'faute' });

    // Nouvelle manche : Kinito concédé
    state = nextKinitoRound(state);
    state = rollKinitoCup(state, createSequenceRng([dieSample(1), dieSample(2)])); // 21
    state = announceKinito(state, 21);
    state = concedeKinito(state);
    expect(state.phase).toBe('revealed');
    expect(state.lastResolution?.kind).toBe('conceded');
    expect(state.lastResolution?.loserIndex).toBe(2);
    expect(state.playerStats[2]?.culSec).toBe(1);

    state = setKinitoPlayerCount(state, 20);
    expect(state.playerCount).toBe(12);
    state = finishKinitoGame(state);
    expect(state.phase).toBe('finished');
  });
});

describe('Précho engine (E03-REQ-03)', () => {
  it('uses 1 / 2 dice for india / nico, and never plays without a die', () => {
    expect(getPrechoDiceCount('india')).toBe(1);
    expect(getPrechoDiceCount('nico')).toBe(2);

    expect(createPrechoState({ difficulty: 'souka' }).difficulty).toBe('india');

    const india = rollPrechoTurn(
      createPrechoState({ difficulty: 'india', playerCount: 2 }),
      createSequenceRng([capsuleSample('down'), capsuleSample('down'), dieSample(5)]),
    );
    expect(india.lastResult?.dice).toEqual([5]);
    expect(india.lastResult?.kind).toBe('drink');
    expect(india.lastResult?.sips).toBe(5);
    expect(india.totalSipsDrunk).toBe(5);

    const nico = rollPrechoTurn(
      createPrechoState({ difficulty: 'nico', playerCount: 2 }),
      createSequenceRng([capsuleSample('up'), capsuleSample('up'), dieSample(4), dieSample(6)]),
    );
    expect(nico.lastResult?.dice).toEqual([4, 6]);
    expect(nico.lastResult?.kind).toBe('give');
    expect(nico.lastResult?.sips).toBe(10);
  });

  it('tracks Précho role transitions cleanly and handles weird figure', () => {
    let state = createPrechoState({ difficulty: 'india', playerCount: 2 });

    // Joueur 0 fait 1 endroit / 1 envers sans Précho -> devient Précho, 0 gorgée même avec dé=6
    state = rollPrechoTurn(
      state,
      createSequenceRng([capsuleSample('up'), capsuleSample('down'), dieSample(6)]),
    );
    expect(state.lastResult?.kind).toBe('become_precho');
    expect(state.lastResult?.sips).toBe(0);
    expect(state.prechoPlayerIndex).toBe(0);

    // Joueur 1 fait 1/1 pendant que Joueur 0 est Précho -> le Précho boit le dé et le reste
    state = rollPrechoTurn(
      state,
      createSequenceRng([capsuleSample('down'), capsuleSample('up'), dieSample(3)]),
    );
    expect(state.lastResult?.kind).toBe('precho_drinks');
    expect(state.lastResult?.sips).toBe(3);
    expect(state.totalSipsDrunk).toBe(3);
    expect(state.prechoPlayerIndex).toBe(0);

    // Joueur 0 refait 1/1 -> sort du rôle Précho
    state = rollPrechoTurn(
      state,
      createSequenceRng([capsuleSample('up'), capsuleSample('down'), dieSample(2)]),
    );
    expect(state.lastResult?.kind).toBe('exit_precho');
    expect(state.prechoPlayerIndex).toBeNull();

    // Figure bizarre -> table décide sans changer le Précho
    state = triggerPrechoWeirdFigure(state);
    expect(state.lastResult?.kind).toBe('weird_figure');
    expect(state.prechoPlayerIndex).toBeNull();

    state = setPrechoDifficulty(state, 'nico');
    expect(state.difficulty).toBe('nico');
    state = setPrechoPlayerCount(state, 1);
    expect(state.playerCount).toBe(2);
    state = finishPrechoGame(state);
    expect(state.phase).toBe('finished');
  });
});

describe('Finito engine (E03-REQ-04)', () => {
  it('souka: lowest Kinito-ranked score loses cul sec, and ties trigger recursive duel', () => {
    let state = createFinitoState({ difficulty: 'souka', playerCount: 3 });
    expect(getFinitoCurrentPlayerIndex(state)).toBe(0);

    // J0 = 51 (en souka: pas de gorgée collective), J1 = 32, J2 = 32 -> égalité duel entre J1 et J2
    state = rollFinitoTurn(state, createSequenceRng([dieSample(5), dieSample(1)]));
    expect(state.collectiveFiftyOneCount).toBe(0);
    state = rollFinitoTurn(state, createSequenceRng([dieSample(3), dieSample(2)]));
    state = rollFinitoTurn(state, createSequenceRng([dieSample(2), dieSample(3)]));

    expect(state.phase).toBe('duel');
    expect(state.duelParticipants).toEqual([1, 2]);
    expect(getFinitoCurrentPlayerIndex(state)).toBe(1);

    // Duel 1 : nouvelle égalité 11 vs 11
    state = rollFinitoTurn(state, createSequenceRng([dieSample(1), dieSample(1)]));
    state = rollFinitoTurn(state, createSequenceRng([dieSample(1), dieSample(1)]));
    expect(state.phase).toBe('duel');
    expect(state.duelParticipants).toEqual([1, 2]);

    // Duel 2 : J1 fait 11 (paire, bat 64 !), J2 fait 64 -> J2 perd cul sec
    state = rollFinitoTurn(state, createSequenceRng([dieSample(1), dieSample(1)]));
    state = rollFinitoTurn(state, createSequenceRng([dieSample(6), dieSample(4)]));
    expect(state.phase).toBe('round_over');
    expect(state.loserIndex).toBe(2);
    expect(state.playerStats[2]?.culSec).toBe(1);

    state = nextFinitoRound(state);
    expect(state.roundNumber).toBe(2);
    expect(state.phase).toBe('rolling');
    expect(getFinitoCurrentPlayerIndex(state)).toBe(2);
  });

  it('india: 51 triggers collective sips equal to playerCount and round continues', () => {
    let state = createFinitoState({ difficulty: 'india', playerCount: 3 });

    state = rollFinitoTurn(state, createSequenceRng([dieSample(5), dieSample(1)])); // 51 !
    expect(state.collectiveFiftyOneCount).toBe(1);
    expect(state.lastRoll?.triggeredFiftyOne).toBe(true);
    expect(state.playerStats.map((s) => s.sips)).toEqual([3, 3, 3]);
    expect(state.phase).toBe('rolling');

    state = rollFinitoTurn(state, createSequenceRng([dieSample(6), dieSample(4)])); // 64
    state = rollFinitoTurn(state, createSequenceRng([dieSample(3), dieSample(1)])); // 31 -> perdant
    expect(state.phase).toBe('round_over');
    expect(state.loserIndex).toBe(2);
  });

  it('nico: rolling Kinito (21 or 65) enters kinito_distribution and ignores invalid seats', () => {
    let state = createFinitoState({ difficulty: 'nico', playerCount: 3 });
    state = setFinitoDifficulty(state, 'nico');
    state = setFinitoPlayerCount(state, 3);

    // J0 fait 65 (Kinito !) -> phase distribution
    state = rollFinitoTurn(state, createSequenceRng([dieSample(6), dieSample(5)]));
    expect(state.phase).toBe('kinito_distribution');
    expect(state.pendingKinitoFromIndex).toBe(0);
    expect(state.pendingKinitoScore).toBe(65);
    expect(state.playerStats[0]?.kinitosRolled).toBe(1);

    // Siège invalide ignoré
    expect(distributeFinitoKinito(state, 99)).toBe(state);
    expect(distributeFinitoKinito(state, -1)).toBe(state);

    // Distribue à J2
    state = distributeFinitoKinito(state, 2);
    expect(state.phase).toBe('rolling');
    expect(state.kinitoEvents).toEqual([{ fromPlayerIndex: 0, toPlayerIndex: 2, score: 65 }]);
    expect(state.playerStats[2]?.culSec).toBe(1);
    expect(getFinitoCurrentPlayerIndex(state)).toBe(1);

    // J1 fait 44, J2 fait 31 -> fin de manche, J2 perd aussi cul sec
    state = rollFinitoTurn(state, createSequenceRng([dieSample(4), dieSample(4)]));
    state = rollFinitoTurn(state, createSequenceRng([dieSample(3), dieSample(1)]));
    expect(state.phase).toBe('round_over');
    expect(state.loserIndex).toBe(2);
    expect(state.playerStats[2]?.culSec).toBe(2);

    // Resize ignoré pendant round_over
    expect(setFinitoPlayerCount(state, 5)).toBe(state);

    state = finishFinitoGame(state);
    expect(state.phase).toBe('finished');
  });
});

function dieSidesSample(sides: number, value: number): number {
  return (value - 1) / sides + 0.001;
}

describe('rollDieSides (shared E03)', () => {
  it('supports d6 and d12 with strict bounds and rejects invalid side counts', () => {
    expect(rollDieSides(12, () => -1)).toBe(1);
    expect(rollDieSides(12, () => 0)).toBe(1);
    expect(rollDieSides(12, () => 1)).toBe(12);
    expect(rollDieSides(12, () => dieSidesSample(12, 7))).toBe(7);
    expect(() => rollDieSides(1)).toThrow(RangeError);
    expect(() => rollDieSides(3.5)).toThrow(RangeError);
  });
});

describe('Jeu des duels engine (E03-REQ-05)', () => {
  it('evaluates 7/9/11 and pairs differently between souka and india/nico', () => {
    expect(evaluateDuelsRoll(3, 4, 'souka')).toMatchObject({
      isValid: true,
      strengthRank: 0,
      addedSips: 2,
    });
    expect(evaluateDuelsRoll(4, 5, 'souka')).toMatchObject({
      isValid: true,
      strengthRank: 0,
      addedSips: 2,
    });
    expect(evaluateDuelsRoll(5, 6, 'souka')).toMatchObject({
      isValid: true,
      strengthRank: 0,
      addedSips: 2,
    });
    expect(evaluateDuelsRoll(1, 1, 'souka')).toMatchObject({
      isValid: true,
      strengthRank: 1,
      addedSips: 1,
    });
    expect(evaluateDuelsRoll(6, 6, 'souka')).toMatchObject({
      isValid: true,
      strengthRank: 6,
      addedSips: 6,
    });
    expect(evaluateDuelsRoll(2, 3, 'souka')).toMatchObject({
      isValid: false,
      strengthRank: -1,
      addedSips: 0,
    });

    // India & Nico: paires égales en force (rank 1) et doublées (+2×face)
    expect(evaluateDuelsRoll(2, 2, 'india')).toMatchObject({
      isValid: true,
      strengthRank: 1,
      addedSips: 4,
    });
    expect(evaluateDuelsRoll(6, 6, 'india')).toMatchObject({
      isValid: true,
      strengthRank: 1,
      addedSips: 12,
    });
    expect(evaluateDuelsRoll(1, 1, 'nico')).toMatchObject({
      isValid: true,
      strengthRank: 1,
      addedSips: 2,
    });
    expect(evaluateDuelsRoll(6, 6, 'nico')).toMatchObject({
      isValid: true,
      strengthRank: 1,
      addedSips: 12,
    });
  });

  it('escalates duels, excludes drinking players (with explicit 2-player override), and settles loser pot', () => {
    let state = createDuelsState({ difficulty: 'india', playerCount: 3 });
    // J0 fait paire de 3 -> +6 gorgées, phase choosing_target
    state = rollDuelsTurn(state, createSequenceRng([dieSample(3), dieSample(3)]));
    expect(state.phase).toBe('choosing_target');
    expect(state.potSips).toBe(6);

    // J1 déjà en train de boire -> exclu des cibles valides
    state = toggleDuelsPlayerDrinking(state, 1);
    expect(getValidDuelsTargets(state)).toEqual([2]);
    // Tenter de défier J1 (en train de boire) ou soi-même (J0) ou hors borne est ignoré
    expect(challengeDuelsTarget(state, 1)).toBe(state);
    expect(challengeDuelsTarget(state, 0)).toBe(state);
    expect(challengeDuelsTarget(state, 99)).toBe(state);

    // Défi vers J2 valide
    state = challengeDuelsTarget(state, 2);
    expect(state.phase).toBe('challenging');
    expect(state.activePlayerIndex).toBe(2);

    // En India, paire de 1 (rank 1) égale paire de 3 (rank 1) -> escalade +2 (total 8)
    state = rollDuelsTurn(state, createSequenceRng([dieSample(1), dieSample(1)]));
    expect(state.phase).toBe('choosing_target');
    expect(state.potSips).toBe(8);
    expect(state.duelChainCount).toBe(2);

    // J2 défie J0
    state = challengeDuelsTarget(state, 0);
    // J0 fait 9 (rank 0 < rank 1) -> J0 perd et boit 8 gorgées
    state = rollDuelsTurn(state, createSequenceRng([dieSample(4), dieSample(5)]));
    expect(state.phase).toBe('round_over');
    expect(state.loserIndex).toBe(0);
    expect(state.playerStats[0]?.sips).toBe(8);
    expect(state.drinkingPlayerIndices).toContain(0);

    // Nouvelle manche : J1 démarre
    state = nextDuelsRound(state);
    expect(state.roundNumber).toBe(2);
    expect(state.phase).toBe('rolling');
    expect(state.activePlayerIndex).toBe(1);

    // Vérifier l'override explicite à 2 joueurs
    let twoP = createDuelsState({ difficulty: 'souka', playerCount: 2 });
    twoP = toggleDuelsPlayerDrinking(twoP, 1);
    twoP = rollDuelsTurn(twoP, createSequenceRng([dieSample(3), dieSample(4)])); // 7
    expect(getValidDuelsTargets(twoP)).toEqual([]);
    expect(challengeDuelsTarget(twoP, 1)).toBe(twoP);
    expect(getValidDuelsTargets(twoP, { allowDrinkingOverride: true })).toEqual([1]);
    twoP = challengeDuelsTarget(twoP, 1, { allowDrinkingOverride: true });
    expect(twoP.phase).toBe('challenging');
    expect(twoP.activePlayerIndex).toBe(1);

    // Helpers
    expect(setDuelsPlayerCount(createDuelsState({ playerCount: 3 }), 15).playerCount).toBe(12);
    expect(setDuelsDifficulty(createDuelsState({ difficulty: 'souka' }), 'nico').difficulty).toBe(
      'nico',
    );
    expect(setDuelsDifficulty(twoP, 'nico')).toBe(twoP);
    expect(finishDuelsGame(twoP).phase).toBe('finished');
  });

  it('nico: triggers immediate cul sec on 3 consecutive null rolls', () => {
    const nullRng = createSequenceRng([dieSample(1), dieSample(2)]); // 3

    // En souka/india, les jets nuls n'incrémentent pas consecutiveNullRolls (évite un report vers nico)
    let soukaNull = createDuelsState({ difficulty: 'souka', playerCount: 3 });
    soukaNull = rollDuelsTurn(soukaNull, nullRng);
    soukaNull = rollDuelsTurn(soukaNull, nullRng);
    expect(soukaNull.consecutiveNullRolls).toBe(0);
    soukaNull = setDuelsDifficulty(soukaNull, 'nico');
    expect(soukaNull.difficulty).toBe('nico');
    expect(soukaNull.consecutiveNullRolls).toBe(0);

    // Changement de difficulté verrouillé pendant un duel en cours
    let midDuel = createDuelsState({ difficulty: 'souka', playerCount: 3 });
    midDuel = rollDuelsTurn(midDuel, createSequenceRng([dieSample(6), dieSample(6)]));
    expect(midDuel.phase).toBe('choosing_target');
    expect(setDuelsDifficulty(midDuel, 'india')).toBe(midDuel);

    let state = createDuelsState({ difficulty: 'nico', playerCount: 3 });

    state = rollDuelsTurn(state, nullRng);
    expect(state.consecutiveNullRolls).toBe(1);
    expect(state.phase).toBe('rolling');

    state = rollDuelsTurn(state, nullRng);
    expect(state.consecutiveNullRolls).toBe(2);
    expect(state.phase).toBe('rolling');

    state = rollDuelsTurn(state, nullRng);
    expect(state.phase).toBe('round_over');
    expect(state.loserIndex).toBe(0);
    expect(state.lastOutcome?.kind).toBe('triple_null_cul_sec');
    expect(state.playerStats[0]?.culSec).toBe(1);
  });
});

describe('Chiffou-doigts engine (E03-REQ-06)', () => {
  it('has no die in souka, 1 in india and 2 in nico', () => {
    const souka = createChiffouState('souka');
    expect(rollChiffouDice(souka)).toBe(souka);
    expect(createChiffouState('unique').difficulty).toBe('souka');

    const india = rollChiffouDice(createChiffouState('india'), () => dieSidesSample(6, 4));
    expect(india.roll).toEqual({ dice: [4], total: 4 });

    const nico = rollChiffouDice(
      setChiffouDifficulty(india, 'nico'),
      createSequenceRng([dieSidesSample(6, 4), dieSidesSample(6, 5)]),
    );
    expect(nico.roll).toEqual({ dice: [4, 5], total: 9 });
    expect(nico.rollCount).toBe(2);
  });

  it('clears the roll when the difficulty changes and stops once finished', () => {
    const rolled = rollChiffouDice(createChiffouState('india'));
    expect(setChiffouDifficulty(rolled, 'souka').roll).toBeNull();
    const finished = finishChiffouGame(rolled);
    expect(rollChiffouDice(finished)).toBe(finished);
  });
});

describe('Wizz Wazz Wouzz engine (E03-REQ-06)', () => {
  it('blocks Wazz and Wouzz on turn 1, then flips direction on Wazz and tracks animals non-blockingly', () => {
    let state = createWizzState({ difficulty: 'india', playerCount: 4 });
    expect(isWizzFirstTurn(state)).toBe(true);
    expect(state.direction).toBe('cw');

    // Wazz et Wouzz ignorés au 1er tour
    expect(playWazz(state)).toBe(state);
    expect(playWouzz(state, 2)).toBe(state);

    // Wizz au 1er tour -> J0 -> J1 (horaire)
    state = playWizz(state);
    expect(isWizzFirstTurn(state)).toBe(false);
    expect(state.currentPlayerIndex).toBe(1);

    // Wazz au 2e tour -> inverse vers anti-horaire, J1 -> J0
    state = playWazz(state);
    expect(state.direction).toBe('ccw');
    expect(state.currentPlayerIndex).toBe(0);

    // Wouzz vers soi-même (J0) ignoré
    expect(playWouzz(state, 0)).toBe(state);

    // Wouzz vers J3 -> attente animal
    state = playWouzz(state, 3);
    expect(state.currentPlayerIndex).toBe(3);
    expect(state.awaitingAnimalForIndex).toBe(3);

    // Animal inédit enregistré
    state = recordWizzAnimal(state, 'Éléphant');
    expect(state.citedAnimals).toEqual(['Éléphant']);
    expect(state.duplicateAnimalWarning).toBeNull();
    expect(state.awaitingAnimalForIndex).toBeNull();

    // Doublon (sans accent / casse différente) signalé sans bloquer le jeu
    state = recordWizzAnimal(state, 'elephant');
    expect(state.citedAnimals).toEqual(['Éléphant']);
    expect(state.duplicateAnimalWarning).toContain('déjà cité');
    expect(state.phase).toBe('playing');

    // Continuer de jouer normalement efface l'avertissement
    state = playWizz(state);
    expect(state.currentPlayerIndex).toBe(2); // ccw depuis 3
    expect(state.duplicateAnimalWarning).toBeNull();

    state = clearWizzAnimals(state);
    expect(state.citedAnimals).toEqual([]);
    state = resetWizzRound(state);
    expect(state.roundNumber).toBe(2);
    expect(isWizzFirstTurn(state)).toBe(true);
    state = setWizzPlayerCount(state, 25);
    expect(state.playerCount).toBe(20);
    state = setWizzDifficulty(state, 'nico');
    expect(state.difficulty).toBe('nico');
    expect(finishWizzGame(state).phase).toBe('finished');
  });

  it('applies exact penalties for souka (3g), india (5/8/10g) and nico (cul sec)', () => {
    expect(getWizzPenalty('souka', 'animal')).toEqual({ kind: 'sips', count: 3, label: '3 gorgées' });
    expect(getWizzPenalty('souka', 'wizz')).toEqual({ kind: 'sips', count: 3, label: '3 gorgées' });
    expect(getWizzPenalty('india', 'animal')).toEqual({ kind: 'sips', count: 5, label: '5 gorgées' });
    expect(getWizzPenalty('india', 'wazz_or_slow')).toEqual({
      kind: 'sips',
      count: 8,
      label: '8 gorgées',
    });
    expect(getWizzPenalty('india', 'wizz')).toEqual({ kind: 'sips', count: 10, label: '10 gorgées' });
    expect(getWizzPenalty('nico', 'generic')).toEqual({ kind: 'cul_sec', label: 'Cul sec !' });
    expect(getWizzPenalty('india', 'unknown' as never)).toEqual({
      kind: 'sips',
      count: 8,
      label: '8 gorgées',
    });

    let india = createWizzState({ difficulty: 'india', playerCount: 4 });
    india = recordWizzFault(india, 'animal', 1);
    india = recordWizzFault(india, 'wazz_or_slow', 1);
    india = recordWizzFault(india, 'wizz', 2);
    expect(india.playerStats[1]).toEqual({ faults: 2, sips: 13, culSec: 0 });
    expect(india.playerStats[2]).toEqual({ faults: 1, sips: 10, culSec: 0 });

    let nico = createWizzState({ difficulty: 'nico', playerCount: 3 });
    nico = recordWizzFault(nico, 'wizz', 0);
    expect(nico.playerStats[0]).toEqual({ faults: 1, sips: 0, culSec: 1 });
  });
});

describe('E03_TEXTS registry', () => {
  it('exposes non-empty client-safe texts for all 6 local game slugs', () => {
    expect(E03_TEXTS.length).toBeGreaterThan(20);
    for (const id of [
      'host',
      'kinito',
      'precho',
      'finito',
      'jeu-des-duels',
      'chiffou-doigts',
      'wizz-wazz-wouzz',
    ]) {
      expect(E03_TEXTS.some((entry) => entry.id === id)).toBe(true);
    }
    expect(getE03Text('wizz-wazz-wouzz', 'firstTurnRule')).toContain('Wazz');
  });
});
