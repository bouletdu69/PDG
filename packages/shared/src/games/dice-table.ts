import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng, rollDie } from './dice.js';
import { evaluate421, evaluateQuintuplo, evaluateSimultaneousDice } from './tabletop.js';
import type { DieValue, Rng } from './types.js';

/** Jeux de dés arbitrés : l'appli sait qui joue, tranche et compte pour chaque joueur. */
export const DICE_TABLE_SLUGS = ['le-quintuplo', '421', 'jeu-des-des', 'le-jeu-du-de'] as const;
export type DiceTableSlug = (typeof DICE_TABLE_SLUGS)[number];

export function isDiceTableSlug(slug: string): slug is DiceTableSlug {
  return DICE_TABLE_SLUGS.some((entry) => entry === slug);
}

export const DICE_TABLE_MIN_PLAYERS = 2;
export const DICE_TABLE_MAX_PLAYERS = 16;
export const DICE_TIER_MS = 5 * 60 * 1000;

export interface DiceTableScore {
  readonly drunk: number;
  readonly given: number;
  readonly shots: number;
  readonly culSecs: number;
}

export interface DiceThrow {
  readonly player: number;
  readonly values: readonly DieValue[];
}

/** 421 : lancers de la manche, puis duels pour départager les ex æquo. */
export interface Round421 {
  readonly stage: 'main' | 'best' | 'worst';
  readonly queue: readonly number[];
  readonly throws: readonly DiceThrow[];
  readonly winner: number | null;
  readonly worst: readonly number[];
  /** Gorgées du meilleur lancer, `null` pour un cul sec. */
  readonly sips: number | null;
}

export interface QuintuploClaim {
  readonly rank: number;
  readonly face: DieValue;
}

export interface QuintuploRound {
  readonly step: 'roll' | 'announce' | 'respond' | 'reveal';
  readonly claim: QuintuploClaim | null;
  readonly target: number | null;
  readonly pot: number;
}

export interface DiceTableState {
  readonly slug: DiceTableSlug;
  readonly difficulty: DifficultyLevel;
  readonly phase: 'playing' | 'finished';
  readonly scores: readonly DiceTableScore[];
  /** Joueur qui doit lancer ou annoncer. */
  readonly turn: number;
  readonly dice: readonly DieValue[];
  readonly rollCount: number;
  readonly verdict: string | null;
  readonly round421: Round421;
  /** 421 : lancers de la manche ou du duel qui vient de se terminer. */
  readonly lastThrows?: readonly DiceThrow[];
  readonly losses: readonly number[];
  readonly quintuplo: QuintuploRound;
  /** Jeu du dé : gorgées de base, choisies par la table. */
  readonly baseSips: 2 | 3;
  /** Jeu du dé : heure du dernier départ du chrono, `null` à l'arrêt ou en pause. */
  readonly startedAtMs: number | null;
  /** Jeu du dé : temps déjà écoulé avant ce départ. */
  readonly elapsedMs?: number;
  readonly awaitingLastHand: boolean;
}

const EMPTY_SCORE: DiceTableScore = { drunk: 0, given: 0, shots: 0, culSecs: 0 };
const EMPTY_QUINTUPLO: QuintuploRound = { step: 'roll', claim: null, target: null, pot: 0 };

function range(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

function createRound421(players: readonly number[]): Round421 {
  return { stage: 'main', queue: players, throws: [], winner: null, worst: [], sips: null };
}

function clampPlayers(count: number): number {
  return Math.min(DICE_TABLE_MAX_PLAYERS, Math.max(DICE_TABLE_MIN_PLAYERS, Math.round(count)));
}

export function createDiceTableState(
  slug: DiceTableSlug,
  difficulty: DifficultyLevel = 'souka',
  playerCount = 3,
): DiceTableState {
  const players = range(clampPlayers(playerCount));
  return {
    slug,
    difficulty,
    phase: 'playing',
    scores: players.map(() => EMPTY_SCORE),
    turn: 0,
    dice: [],
    rollCount: 0,
    verdict: null,
    round421: createRound421(players),
    losses: players.map(() => 0),
    quintuplo: EMPTY_QUINTUPLO,
    baseSips: 2,
    startedAtMs: null,
    elapsedMs: 0,
    awaitingLastHand: false,
  };
}

/** Entre deux manches seulement : niveau et nombre de joueurs ne changent pas un résultat en cours. */
export function isDiceTableBetweenRounds(state: DiceTableState): boolean {
  if (state.awaitingLastHand) return false;
  if (state.slug === '421') {
    return state.round421.stage === 'main' && state.round421.throws.length === 0;
  }
  if (state.slug === 'le-quintuplo') {
    const { step, claim } = state.quintuplo;
    return step === 'reveal' || (step === 'roll' && claim === null);
  }
  return true;
}

export function setDiceTablePlayerCount(state: DiceTableState, count: number): DiceTableState {
  const next = clampPlayers(count);
  if (next === state.scores.length || !isDiceTableBetweenRounds(state)) return state;
  const players = range(next);
  return {
    ...state,
    scores: players.map((index) => state.scores[index] ?? EMPTY_SCORE),
    losses: players.map((index) => state.losses[index] ?? 0),
    turn: state.turn < next ? state.turn : 0,
    dice: [],
    lastThrows: [],
    verdict: null,
    round421: createRound421(players),
    quintuplo: EMPTY_QUINTUPLO,
  };
}

export function setDiceTableDifficulty(
  state: DiceTableState,
  difficulty: DifficultyLevel,
): DiceTableState {
  if (state.difficulty === difficulty || !isDiceTableBetweenRounds(state)) return state;
  // Le chrono revient à zéro avec le niveau : une longue partie ne fait pas exploser les gorgées.
  return { ...state, difficulty, losses: state.losses.map(() => 0), startedAtMs: null, elapsedMs: 0 };
}

export function finishDiceTable(state: DiceTableState): DiceTableState {
  return state.phase === 'finished' ? state : { ...state, phase: 'finished' };
}

function addScore(
  scores: readonly DiceTableScore[],
  player: number,
  change: Partial<DiceTableScore>,
): readonly DiceTableScore[] {
  return scores.map((score, index) =>
    index === player
      ? {
          drunk: score.drunk + (change.drunk ?? 0),
          given: score.given + (change.given ?? 0),
          shots: score.shots + (change.shots ?? 0),
          culSecs: score.culSecs + (change.culSecs ?? 0),
        }
      : score,
  );
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count > 1 ? 's' : ''}`;
}

const sipsText = (count: number) => plural(count, 'gorgée');
const nameOf = (player: number) => `Joueur ${player + 1}`;

function listNames(players: readonly number[]): string {
  const names = players.map(nameOf);
  return names.length > 1
    ? `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`
    : (names[0] ?? '');
}

function rollMany(count: number, rng: Rng): DieValue[] {
  return Array.from({ length: count }, () => rollDie(rng));
}

/* ---------- 421 ---------- */

const SIPS_421: Readonly<Record<'souka' | 'hard', readonly (number | null)[]>> = {
  souka: [0, 2, 3, 4, 5, 7],
  hard: [0, 3, 4, 6, 8, null],
};

/** Force d'un lancer : la combinaison d'abord, puis ses chiffres. */
export function get421Strength(values: readonly DieValue[]): number {
  const { rank } = evaluate421(values);
  const [high = 0, middle = 0, low = 0] = [...values].sort((a, b) => b - a);
  const kicker = high === middle ? low : high;
  const detail = rank === 2 ? middle * 10 + kicker : high * 100 + middle * 10 + low;
  return rank * 1000 + detail;
}

function getExtremes(throws: readonly DiceThrow[]): { best: number[]; worst: number[] } {
  const strengths = throws.map((entry) => get421Strength(entry.values));
  const max = Math.max(...strengths);
  const min = Math.min(...strengths);
  return {
    best: throws.filter((_, i) => strengths[i] === max).map((entry) => entry.player),
    worst: throws.filter((_, i) => strengths[i] === min).map((entry) => entry.player),
  };
}

function settle421(state: DiceTableState, round: Round421, loser: number): DiceTableState {
  const winner = round.winner ?? 0;
  const streak = (state.losses[loser] ?? 0) + 1;
  const isStreak = state.difficulty === 'nico' && streak >= 2;
  const isCulSec = isStreak || round.sips === null;
  let scores = addScore(
    state.scores,
    loser,
    isCulSec ? { culSecs: 1 } : { drunk: round.sips ?? 0 },
  );
  if (!isCulSec) scores = addScore(scores, winner, { given: round.sips ?? 0 });
  const won = round.stage === 'worst' ? null : round.throws.find((e) => e.player === winner);
  const hand = won ? ` avec ${evaluate421(won.values).label.replace(' !', '').toLowerCase()}` : '';
  const penalty = isCulSec ? 'boit cul sec' : `boit ${sipsText(round.sips ?? 0)}`;
  return {
    ...state,
    scores,
    losses: state.losses.map((_, index) => (index === loser && !isStreak ? streak : 0)),
    turn: loser,
    round421: createRound421(
      range(state.scores.length).map((offset) => (loser + offset) % state.scores.length),
    ),
    verdict: `${nameOf(winner)} gagne${hand} : ${nameOf(loser)} ${penalty}${
      isStreak ? ' (2 défaites d’affilée)' : ''
    } !`,
  };
}

function startDuel(
  state: DiceTableState,
  round: Round421,
  stage: 'best' | 'worst',
  players: readonly number[],
): DiceTableState {
  return {
    ...state,
    round421: { ...round, stage, queue: players, throws: [] },
    turn: players[0] ?? 0,
    verdict: `Égalité ${stage === 'best' ? 'en tête' : 'en bas'} : duel entre ${listNames(players)}.`,
  };
}

function resolve421(state: DiceTableState, round: Round421): DiceTableState {
  const { best, worst } = getExtremes(round.throws);
  if (round.stage === 'main') {
    const top = round.throws.find((entry) => entry.player === best[0]);
    if (best.length === round.throws.length || !top) {
      return {
        ...state,
        round421: createRound421(round.throws.map((entry) => entry.player)),
        turn: round.throws[0]?.player ?? 0,
        verdict: 'Égalité parfaite : tout le monde relance.',
      };
    }
    const table = SIPS_421[state.difficulty === 'souka' ? 'souka' : 'hard'];
    const next: Round421 = {
      ...round,
      worst,
      sips: table[evaluate421(top.values).rank] ?? null,
      winner: best.length === 1 ? (best[0] ?? null) : null,
    };
    if (best.length > 1) return startDuel(state, next, 'best', best);
    if (worst.length > 1) return startDuel(state, next, 'worst', worst);
    return settle421(state, next, worst[0] ?? 0);
  }
  if (round.stage === 'best') {
    if (best.length > 1) return startDuel(state, round, 'best', best);
    const next = { ...round, winner: best[0] ?? null };
    if (round.worst.length > 1) return startDuel(state, next, 'worst', round.worst);
    return settle421(state, next, round.worst[0] ?? 0);
  }
  if (worst.length > 1) return startDuel(state, round, 'worst', worst);
  return settle421(state, round, worst[0] ?? 0);
}

function roll421(state: DiceTableState, rng: Rng): DiceTableState {
  const [player, ...queue] = state.round421.queue;
  if (player === undefined) return state;
  const dice = rollMany(3, rng);
  const round = {
    ...state.round421,
    queue,
    throws: [...state.round421.throws, { player, values: dice }],
  };
  const next: DiceTableState = {
    ...state,
    dice,
    rollCount: state.rollCount + 1,
    round421: round,
    turn: queue[0] ?? player,
    verdict: `${nameOf(player)} : ${evaluate421(dice).label}`,
  };
  return queue.length > 0 ? next : resolve421({ ...next, lastThrows: round.throws }, round);
}

/* ---------- Jeu des dés ---------- */

function rollTogether(state: DiceTableState, rng: Rng): DiceTableState {
  const dice = rollMany(state.scores.length, rng);
  const result = evaluateSimultaneousDice(dice);
  const next = { ...state, dice, rollCount: state.rollCount + 1 };
  if (result.allSame) {
    const sips = result.min * result.min;
    const isNico = state.difficulty === 'nico';
    return {
      ...next,
      scores: range(dice.length).reduce(
        (scores, player) => addScore(scores, player, isNico ? { drunk: sips } : { culSecs: 1 }),
        state.scores,
      ),
      verdict: isNico
        ? `Tous à ${result.min} : tout le monde boit ${sipsText(sips)} !`
        : `Tous à ${result.min} : cul sec général !`,
    };
  }
  const isShot = result.hasOneAndSix && state.difficulty !== 'souka';
  const shots = state.difficulty === 'nico' ? result.sixCount : 1;
  const verb = result.minIndices.length > 1 ? 'boivent chacun' : 'boit';
  return {
    ...next,
    scores: result.minIndices.reduce(
      (scores, player) => addScore(scores, player, isShot ? { shots } : { drunk: result.diff }),
      state.scores,
    ),
    verdict: `${listNames(result.minIndices)} ${verb} ${
      isShot ? `${plural(shots, 'shot')} (1 contre 6)` : sipsText(result.diff)
    } !`,
  };
}

/* ---------- Jeu du dé ---------- */

export function getDiceTimerMs(state: DiceTableState, nowMs: number): number {
  const running = state.startedAtMs === null ? 0 : Math.max(0, nowMs - state.startedAtMs);
  return (state.elapsedMs ?? 0) + running;
}

export function toggleDiceTimer(state: DiceTableState, nowMs: number = Date.now()): DiceTableState {
  return state.startedAtMs === null
    ? { ...state, startedAtMs: nowMs }
    : { ...state, startedAtMs: null, elapsedMs: getDiceTimerMs(state, nowMs) };
}

/** Le chrono et les gorgées repartent de zéro ; il continue de tourner s'il tournait. */
export function resetDiceTimer(state: DiceTableState, nowMs: number = Date.now()): DiceTableState {
  return { ...state, startedAtMs: state.startedAtMs === null ? null : nowMs, elapsedMs: 0 };
}

export function getDiceTier(state: DiceTableState, nowMs: number): number {
  if (state.difficulty === 'souka') return 0;
  return Math.floor(getDiceTimerMs(state, nowMs) / DICE_TIER_MS);
}

export function getJeuDuDeSips(state: DiceTableState, base: number, nowMs: number): number {
  const tier = getDiceTier(state, nowMs);
  return state.difficulty === 'nico' ? base * 2 ** tier : base + tier;
}

export function setDiceTableBaseSips(state: DiceTableState, baseSips: 2 | 3): DiceTableState {
  return { ...state, baseSips };
}

function rollSingle(state: DiceTableState, rng: Rng, nowMs: number): DiceTableState {
  if (state.awaitingLastHand) return state;
  const value = rollDie(rng);
  const count = state.scores.length;
  const player = state.turn;
  const sips = getJeuDuDeSips(state, state.baseSips, nowMs);
  // Les noms suivent le sens des aiguilles d'une montre : le suivant est à gauche.
  const left = (player + 1) % count;
  const right = (player - 1 + count) % count;
  const next: DiceTableState = {
    ...state,
    dice: [value],
    rollCount: state.rollCount + 1,
    turn: left,
  };
  const drink = (who: number, why: string): DiceTableState => ({
    ...next,
    scores: addScore(state.scores, who, { drunk: sips }),
    verdict: `${value} : ${nameOf(who)} boit ${sipsText(sips)}${why}.`,
  });
  switch (value) {
    case 1:
      return drink(right, ', voisin de droite');
    case 2:
      return drink(left, ', voisin de gauche');
    case 3:
      return drink(player, '');
    case 4: {
      const given = getJeuDuDeSips(state, 5, nowMs);
      return {
        ...next,
        scores: addScore(state.scores, player, { given }),
        verdict: `4 : ${nameOf(player)} distribue ${sipsText(given)}.`,
      };
    }
    case 5:
      return {
        ...next,
        turn: player,
        awaitingLastHand: true,
        verdict: '5 : levez la main ! Qui a été le dernier ?',
      };
    case 6:
      return {
        ...next,
        scores: range(count).reduce(
          (scores, who) => addScore(scores, who, { drunk: sips }),
          state.scores,
        ),
        verdict: `6 : tout le monde boit ${sipsText(sips)} !`,
      };
  }
}

export function pickLastHand(
  state: DiceTableState,
  player: number,
  nowMs: number = Date.now(),
): DiceTableState {
  if (!state.awaitingLastHand || !state.scores[player]) return state;
  const sips = getJeuDuDeSips(state, state.baseSips, nowMs);
  return {
    ...state,
    awaitingLastHand: false,
    turn: (state.turn + 1) % state.scores.length,
    scores: addScore(state.scores, player, { drunk: sips }),
    verdict: `${nameOf(player)} a levé la main en dernier et boit ${sipsText(sips)}.`,
  };
}

/* ---------- Quintuplo ---------- */

export const QUINTUPLO_COMBOS: ReadonlyArray<{
  readonly rank: number;
  readonly label: string;
  readonly faces: readonly DieValue[];
}> = [
  { rank: 1, label: 'Dé haut', faces: [1, 2, 3, 4, 5, 6] },
  { rank: 2, label: 'Paire', faces: [1, 2, 3, 4, 5, 6] },
  { rank: 3, label: '2 paires', faces: [2, 3, 4, 5, 6] },
  { rank: 4, label: 'Brelan', faces: [1, 2, 3, 4, 5, 6] },
  { rank: 5, label: 'Full', faces: [1, 2, 3, 4, 5, 6] },
  { rank: 6, label: 'Suite', faces: [5, 6] },
  { rank: 7, label: 'Carré', faces: [1, 2, 3, 4, 5, 6] },
  { rank: 8, label: 'Quinte', faces: [1, 2, 3, 4, 5, 6] },
];

const QUINTUPLO_SIPS: Readonly<Record<'souka' | 'hard', readonly number[]>> = {
  souka: [0, 1, 2, 3, 4, 5, 6, 8, 10],
  hard: [0, 1, 2, 4, 6, 8, 10, 15, 20],
};

export function getQuintuploSips(difficulty: DifficultyLevel, rank: number): number {
  return QUINTUPLO_SIPS[difficulty === 'souka' ? 'souka' : 'hard'][rank] ?? 0;
}

export function formatQuintuploClaim(claim: QuintuploClaim): string {
  switch (claim.rank) {
    case 1:
      return `Dé haut : ${claim.face}`;
    case 3:
      return `2 paires, la plus haute de ${claim.face}`;
    case 6:
      return `Suite jusqu’à ${claim.face}`;
    default:
      return `${QUINTUPLO_COMBOS.find((entry) => entry.rank === claim.rank)?.label ?? ''} de ${claim.face}`;
  }
}

/** Meilleure combinaison des 5 dés, avec le chiffre qui départage les égalités. */
export function readQuintuploHand(values: readonly DieValue[]): QuintuploClaim {
  const { rank } = evaluateQuintuplo(values);
  const count = (face: DieValue) => values.filter((value) => value === face).length;
  const needed = rank === 8 ? 5 : rank === 7 ? 4 : rank === 5 || rank === 4 ? 3 : 2;
  const candidates = rank === 1 || rank === 6 ? values : values.filter((v) => count(v) >= needed);
  return { rank, face: Math.max(...candidates) as DieValue };
}

export function isClaimAtLeast(claim: QuintuploClaim, floor: QuintuploClaim | null): boolean {
  if (!floor) return true;
  return claim.rank > floor.rank || (claim.rank === floor.rank && claim.face >= floor.face);
}

export function announceQuintuplo(
  state: DiceTableState,
  claim: QuintuploClaim,
  target: number,
): DiceTableState {
  const round = state.quintuplo;
  const combo = QUINTUPLO_COMBOS.find((entry) => entry.rank === claim.rank);
  if (
    state.slug !== 'le-quintuplo' ||
    round.step !== 'announce' ||
    target === state.turn ||
    !state.scores[target] ||
    !combo?.faces.includes(claim.face) ||
    !isClaimAtLeast(claim, round.claim)
  ) {
    return state;
  }
  const sips = getQuintuploSips(state.difficulty, claim.rank);
  return {
    ...state,
    quintuplo: {
      step: 'respond',
      claim,
      target,
      pot: state.difficulty === 'nico' ? round.pot + sips : sips,
    },
    verdict: null,
  };
}

/** Le défié croit l'annonce : à lui de relancer et d'annoncer au moins aussi bien. */
export function acceptQuintuplo(state: DiceTableState): DiceTableState {
  const round = state.quintuplo;
  if (state.slug !== 'le-quintuplo' || round.step !== 'respond' || round.target === null) {
    return state;
  }
  return {
    ...state,
    turn: round.target,
    quintuplo: { ...round, step: 'roll', target: null },
    verdict: null,
  };
}

export function callQuintuploLiar(state: DiceTableState): DiceTableState {
  const { step, claim, target, pot } = state.quintuplo;
  if (state.slug !== 'le-quintuplo' || step !== 'respond' || !claim || target === null) {
    return state;
  }
  const isTrue = isClaimAtLeast(readQuintuploHand(state.dice), claim);
  const loser = isTrue ? target : state.turn;
  const winner = isTrue ? state.turn : target;
  return {
    ...state,
    scores: addScore(addScore(state.scores, loser, { drunk: pot }), winner, { given: pot }),
    turn: loser,
    quintuplo: { step: 'reveal', claim, target, pot },
    verdict: `${isTrue ? 'C’était vrai' : 'Menteur démasqué'} : ${nameOf(loser)} boit ${sipsText(pot)} !`,
  };
}

/* ---------- Lancer ---------- */

export function canRollDiceTable(state: DiceTableState): boolean {
  if (state.phase === 'finished' || state.awaitingLastHand) return false;
  if (state.slug !== 'le-quintuplo') return true;
  return state.quintuplo.step === 'roll' || state.quintuplo.step === 'reveal';
}

export function rollDiceTable(
  state: DiceTableState,
  rng: Rng = createDefaultRng(),
  nowMs: number = Date.now(),
): DiceTableState {
  if (!canRollDiceTable(state)) return state;
  switch (state.slug) {
    case '421':
      return roll421(state, rng);
    case 'jeu-des-des':
      return rollTogether(state, rng);
    case 'le-jeu-du-de':
      return rollSingle(state, rng, nowMs);
    case 'le-quintuplo': {
      const previous = state.quintuplo.step === 'reveal' ? EMPTY_QUINTUPLO : state.quintuplo;
      return {
        ...state,
        dice: rollMany(5, rng),
        rollCount: state.rollCount + 1,
        quintuplo: { ...previous, step: 'announce' },
        verdict: null,
      };
    }
  }
}
