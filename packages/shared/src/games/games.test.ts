import { describe, expect, it } from 'vitest';
import {
  ALL_KINITO_SCORES_ORDERED,
  announceKinito,
  believeKinito,
  challengeKinito,
  compareKinitoScores,
  concedeKinito,
  createFinitoState,
  createKinitoState,
  createPrechoState,
  distributeFinitoKinito,
  finishFinitoGame,
  finishKinitoGame,
  finishPrechoGame,
  getFinitoCurrentPlayerIndex,
  getKinitoRank,
  getKinitoSipPenalty,
  getLegalKinitoAnnouncements,
  getPrechoDiceCount,
  isKinitoScore,
  isPairScore,
  isValidKinitoScore,
  nextFinitoRound,
  nextKinitoRound,
  normalizeKinitoScore,
  rollDie,
  rollFinitoTurn,
  rollKinitoCup,
  rollPrechoTurn,
  rollTwoDice,
  setFinitoDifficulty,
  setFinitoPlayerCount,
  setKinitoPlayerCount,
  setPrechoDifficulty,
  setPrechoPlayerCount,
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
    expect(getLegalKinitoAnnouncements(54)).not.toContain(54);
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
  it('uses 0 / 1 / 2 dice for souka / india / nico', () => {
    expect(getPrechoDiceCount('souka')).toBe(0);
    expect(getPrechoDiceCount('india')).toBe(1);
    expect(getPrechoDiceCount('nico')).toBe(2);

    const souka = rollPrechoTurn(
      createPrechoState({ difficulty: 'souka', playerCount: 2 }),
      createSequenceRng([capsuleSample('up'), capsuleSample('up')]),
    );
    expect(souka.lastResult?.dice).toEqual([]);
    expect(souka.lastResult?.kind).toBe('give');
    expect(souka.lastResult?.sips).toBe(1);
    expect(souka.totalSipsGiven).toBe(1);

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

    // Joueur 1 fait 1/1 pendant que Joueur 0 est Précho -> inchangé
    state = rollPrechoTurn(
      state,
      createSequenceRng([capsuleSample('down'), capsuleSample('up'), dieSample(3)]),
    );
    expect(state.lastResult?.kind).toBe('precho_unchanged');
    expect(state.lastResult?.sips).toBe(0);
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
