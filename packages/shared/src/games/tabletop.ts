import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng, rollDie } from './dice.js';
import type { DieValue, Rng } from './types.js';

/**
 * Moteur pur et client-safe des jeux de dés, de 52 cartes et de tarot (`78 cartes`).
 * Aucune dépendance à `zod`, `node:fs` ni aux noms civils (`INV-7`).
 */

export const TABLETOP_GAME_SLUGS = [
  // Jeux de dés (5)
  'le-quintuplo',
  'plus-ou-moins-version-des',
  '421',
  'jeu-des-des',
  'le-jeu-du-de',
  // Jeux de 52 cartes (13)
  'la-fleure',
  'plu-ou-moin',
  'la-gay-guerre',
  'le-podeck',
  'le-dealeur',
  'l-autobus',
  'dutch',
  'traversee-du-desert',
  'double-face',
  'ligne-verte',
  'jeu-des-chevaux',
  'pyramide-de-l-ivresse',
  'plus-ou-moins-version-cartes',
  // Jeu de tarot 78 cartes (1)
  'le-rato',
] as const;

export type TabletopGameSlug = (typeof TABLETOP_GAME_SLUGS)[number];

const TABLETOP_GAME_SLUG_SET = new Set<string>(TABLETOP_GAME_SLUGS);

export function isTabletopGameSlug(slug: string): slug is TabletopGameSlug {
  return TABLETOP_GAME_SLUG_SET.has(slug);
}

export type DiceEvaluatorKind =
  | 'quintuplo'
  | '421'
  | 'plus_moins_dice'
  | 'simultaneous_players'
  | 'jeu_du_de';

export interface DiceTabletopPreset {
  readonly kind: 'dice';
  readonly defaultCount: number;
  readonly minCount: number;
  readonly maxCount: number;
  readonly defaultCupHidden: boolean;
  readonly allowLock: boolean;
  readonly evaluator: DiceEvaluatorKind;
  readonly showTimer: boolean;
  readonly simultaneousPlayers: boolean;
}

export type TabletopCardLayout =
  | 'flower'
  | 'autobus'
  | 'ligne_verte'
  | 'pyramid'
  | 'horses'
  | 'duel'
  | 'pile'
  | 'three_piles'
  | 'secret_draw'
  | 'free'
  | 'tarot';

export type TabletopDeckType = 'standard52' | 'tarot78';

export interface CardTabletopPreset {
  readonly kind: 'cards';
  readonly deckType: TabletopDeckType;
  readonly layout: TabletopCardLayout;
  readonly flagHeads?: boolean;
  readonly allowSecretHand?: boolean;
  readonly defaultHandSize?: number;
  readonly showRankTracker?: boolean;
  readonly highlightDoubleFace?: boolean;
}

export type TabletopPreset = DiceTabletopPreset | CardTabletopPreset;

export function getTabletopPreset(
  slug: TabletopGameSlug,
  difficulty: DifficultyLevel = 'india',
): TabletopPreset {
  switch (slug) {
    case 'le-quintuplo':
      return {
        kind: 'dice',
        defaultCount: 5,
        minCount: 1,
        maxCount: 6,
        defaultCupHidden: true,
        allowLock: true,
        evaluator: 'quintuplo',
        showTimer: false,
        simultaneousPlayers: false,
      };
    case '421':
      return {
        kind: 'dice',
        defaultCount: 3,
        minCount: 1,
        maxCount: 6,
        defaultCupHidden: false,
        allowLock: true,
        evaluator: '421',
        showTimer: false,
        simultaneousPlayers: false,
      };
    case 'plus-ou-moins-version-des':
      return {
        kind: 'dice',
        defaultCount: difficulty === 'nico' ? 3 : 2,
        minCount: 1,
        maxCount: 6,
        defaultCupHidden: false,
        allowLock: false,
        evaluator: 'plus_moins_dice',
        showTimer: false,
        simultaneousPlayers: false,
      };
    case 'jeu-des-des':
      return {
        kind: 'dice',
        defaultCount: 4,
        minCount: 2,
        maxCount: 12,
        defaultCupHidden: false,
        allowLock: false,
        evaluator: 'simultaneous_players',
        showTimer: false,
        simultaneousPlayers: true,
      };
    case 'le-jeu-du-de':
      return {
        kind: 'dice',
        defaultCount: 1,
        minCount: 1,
        maxCount: 6,
        defaultCupHidden: false,
        allowLock: false,
        evaluator: 'jeu_du_de',
        showTimer: true,
        simultaneousPlayers: false,
      };
    case 'la-fleure':
      return { kind: 'cards', deckType: 'standard52', layout: 'flower' };
    case 'l-autobus':
      return { kind: 'cards', deckType: 'standard52', layout: 'autobus' };
    case 'ligne-verte':
      return { kind: 'cards', deckType: 'standard52', layout: 'ligne_verte' };
    case 'traversee-du-desert':
      return {
        kind: 'cards',
        deckType: 'standard52',
        layout: 'pyramid',
        flagHeads: true,
        allowSecretHand: false,
      };
    case 'pyramide-de-l-ivresse':
      return {
        kind: 'cards',
        deckType: 'standard52',
        layout: 'pyramid',
        flagHeads: false,
        allowSecretHand: true,
        defaultHandSize: 3,
      };
    case 'jeu-des-chevaux':
      return { kind: 'cards', deckType: 'standard52', layout: 'horses' };
    case 'la-gay-guerre':
      return { kind: 'cards', deckType: 'standard52', layout: 'duel' };
    case 'plu-ou-moin':
      return { kind: 'cards', deckType: 'standard52', layout: 'pile' };
    case 'double-face':
      return {
        kind: 'cards',
        deckType: 'standard52',
        layout: 'pile',
        highlightDoubleFace: true,
      };
    case 'plus-ou-moins-version-cartes':
      return { kind: 'cards', deckType: 'standard52', layout: 'three_piles' };
    case 'le-dealeur':
      return {
        kind: 'cards',
        deckType: 'standard52',
        layout: 'secret_draw',
        showRankTracker: true,
      };
    case 'le-podeck':
      return {
        kind: 'cards',
        deckType: 'standard52',
        layout: 'free',
        allowSecretHand: true,
        defaultHandSize: 7,
      };
    case 'dutch':
      return {
        kind: 'cards',
        deckType: 'standard52',
        layout: 'free',
        allowSecretHand: true,
        defaultHandSize: 4,
      };
    case 'le-rato':
      return {
        kind: 'cards',
        deckType: 'tarot78',
        layout: 'tarot',
        allowSecretHand: true,
        defaultHandSize: 3,
      };
  }
}

export function getTabletopCtaLabel(slug: TabletopGameSlug): string {
  const preset = getTabletopPreset(slug);
  if (preset.kind === 'dice') {
    return 'Jouer avec les dés';
  }
  if (preset.deckType === 'tarot78') {
    return 'Jouer avec le tarot';
  }
  return 'Jouer avec les cartes';
}

export function getTabletopKind(slug: TabletopGameSlug): 'dice' | 'cards' {
  return getTabletopPreset(slug).kind;
}

/* ========================================================================== */
/*  Moteur de dés                                                             */
/* ========================================================================== */

export interface DiceRollHistoryEntry {
  readonly values: readonly DieValue[];
  readonly total: number;
}

export interface DiceTabletopState {
  readonly slug: TabletopGameSlug;
  readonly difficulty: DifficultyLevel;
  readonly phase: 'playing' | 'finished';
  readonly diceCount: number;
  readonly values: readonly DieValue[];
  readonly locked: readonly boolean[];
  readonly cupHidden: boolean;
  readonly hasRolled: boolean;
  readonly rollCount: number;
  readonly previousTotal: number | null;
  readonly history: readonly DiceRollHistoryEntry[];
}

export const DICE_HISTORY_LIMIT = 10;

export function createDiceTabletopState(
  slug: TabletopGameSlug,
  difficulty: DifficultyLevel = 'india',
): DiceTabletopState {
  const preset = getTabletopPreset(slug, difficulty);
  if (preset.kind !== 'dice') {
    throw new Error(`Le jeu ${slug} n'est pas un jeu de dés.`);
  }
  return {
    slug,
    difficulty,
    phase: 'playing',
    diceCount: preset.defaultCount,
    values: Array.from({ length: preset.defaultCount }, () => 1 as DieValue),
    locked: Array.from({ length: preset.defaultCount }, () => false),
    cupHidden: preset.defaultCupHidden,
    hasRolled: false,
    rollCount: 0,
    previousTotal: null,
    history: [],
  };
}

function sumDice(values: readonly DieValue[]): number {
  return values.reduce<number>((sum, val) => sum + val, 0);
}

export function rollTabletopDice(
  state: DiceTabletopState,
  rng: Rng = createDefaultRng(),
): DiceTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const allLocked = state.locked.length > 0 && state.locked.every(Boolean);
  const nextValues: DieValue[] = state.values.map((current, index) => {
    if (!state.hasRolled || allLocked || !state.locked[index]) {
      return rollDie(rng);
    }
    return current;
  });
  const total = sumDice(nextValues);
  const previousTotal = state.hasRolled ? sumDice(state.values) : null;
  const nextHistory: DiceRollHistoryEntry[] = [
    { values: nextValues, total },
    ...state.history,
  ].slice(0, DICE_HISTORY_LIMIT);

  return {
    ...state,
    values: nextValues,
    locked: allLocked ? state.locked.map(() => false) : state.locked,
    hasRolled: true,
    rollCount: state.rollCount + 1,
    previousTotal,
    history: nextHistory,
  };
}

export function toggleTabletopDieLock(
  state: DiceTabletopState,
  index: number,
): DiceTabletopState {
  if (!state.hasRolled || state.phase === 'finished') {
    return state;
  }
  if (index < 0 || index >= state.locked.length) {
    return state;
  }
  const preset = getTabletopPreset(state.slug, state.difficulty);
  if (preset.kind !== 'dice' || !preset.allowLock) {
    return state;
  }
  return {
    ...state,
    locked: state.locked.map((flag, i) => (i === index ? !flag : flag)),
  };
}

export function setTabletopDiceCount(
  state: DiceTabletopState,
  nextCount: number,
): DiceTabletopState {
  const preset = getTabletopPreset(state.slug, state.difficulty);
  if (preset.kind !== 'dice') {
    return state;
  }
  const clamped = Math.max(preset.minCount, Math.min(preset.maxCount, Math.round(nextCount)));
  if (clamped === state.diceCount) {
    return state;
  }
  return {
    ...state,
    diceCount: clamped,
    values: Array.from({ length: clamped }, (_, i) => state.values[i] ?? (1 as DieValue)),
    locked: Array.from({ length: clamped }, () => false),
    hasRolled: false,
    previousTotal: null,
  };
}

export function setTabletopCupHidden(
  state: DiceTabletopState,
  hidden: boolean,
): DiceTabletopState {
  if (state.cupHidden === hidden) {
    return state;
  }
  return { ...state, cupHidden: hidden };
}

export function setDiceTabletopDifficulty(
  state: DiceTabletopState,
  difficulty: DifficultyLevel,
): DiceTabletopState {
  if (state.difficulty === difficulty) {
    return state;
  }
  if (state.slug === 'plus-ou-moins-version-des') {
    const nextDefault = difficulty === 'nico' ? 3 : 2;
    if (nextDefault !== state.diceCount) {
      return {
        ...setTabletopDiceCount({ ...state, difficulty }, nextDefault),
      };
    }
  }
  return { ...state, difficulty };
}

export function finishDiceTabletop(state: DiceTabletopState): DiceTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  return { ...state, phase: 'finished' };
}

/* ---------- Évaluateurs de dés ---------- */

export interface DiceComboEvaluation {
  readonly label: string;
  readonly sipsLabel: string;
  readonly rank: number;
}

function getValueCounts(values: readonly DieValue[]): Map<DieValue, number> {
  const counts = new Map<DieValue, number>();
  for (const val of values) {
    counts.set(val, (counts.get(val) ?? 0) + 1);
  }
  return counts;
}

export function evaluateQuintuplo(
  values: readonly DieValue[],
  difficulty: DifficultyLevel = 'india',
): DiceComboEvaluation {
  if (values.length === 0) {
    return { label: 'Aucun dé', sipsLabel: '—', rank: 0 };
  }
  const counts = getValueCounts(values);
  const freqs = Array.from(counts.values()).sort((a, b) => b - a);
  const sortedUnique = Array.from(counts.keys()).sort((a, b) => a - b);
  const high = sortedUnique[sortedUnique.length - 1] ?? 1;
  const isFiveStraight =
    values.length === 5 &&
    sortedUnique.length === 5 &&
    ((sortedUnique[0] === 1 && sortedUnique[4] === 5) ||
      (sortedUnique[0] === 2 && sortedUnique[4] === 6));
  const isSouka = difficulty === 'souka';
  const suffix = difficulty === 'nico' ? ' (cumul)' : '';

  if ((freqs[0] ?? 0) >= 5) {
    return {
      label: `Quinte de ${high}`,
      sipsLabel: `${isSouka ? 10 : 20} gorgées${suffix}`,
      rank: 8,
    };
  }
  if ((freqs[0] ?? 0) === 4) {
    const face = Array.from(counts.entries()).find(([, c]) => c === 4)?.[0] ?? high;
    return {
      label: `Carré de ${face}`,
      sipsLabel: `${isSouka ? 8 : 15} gorgées${suffix}`,
      rank: 7,
    };
  }
  if (isFiveStraight) {
    return {
      label: `Suite (${sortedUnique[0]}–${sortedUnique[4]})`,
      sipsLabel: `${isSouka ? 6 : 10} gorgées${suffix}`,
      rank: 6,
    };
  }
  if (freqs[0] === 3 && freqs[1] === 2) {
    const trips = Array.from(counts.entries()).find(([, c]) => c === 3)?.[0] ?? high;
    const pair = Array.from(counts.entries()).find(([, c]) => c === 2)?.[0] ?? 1;
    return {
      label: `Full (${trips} par ${pair})`,
      sipsLabel: `${isSouka ? 5 : 8} gorgées${suffix}`,
      rank: 5,
    };
  }
  if (freqs[0] === 3) {
    const trips = Array.from(counts.entries()).find(([, c]) => c === 3)?.[0] ?? high;
    return {
      label: `Brelan de ${trips}`,
      sipsLabel: `${isSouka ? 4 : 6} gorgées${suffix}`,
      rank: 4,
    };
  }
  if (freqs[0] === 2 && freqs[1] === 2) {
    const pairFaces = Array.from(counts.entries())
      .filter(([, c]) => c === 2)
      .map(([f]) => f)
      .sort((a, b) => b - a);
    return {
      label: `2 paires (${pairFaces[0]} et ${pairFaces[1]})`,
      sipsLabel: `${isSouka ? 3 : 4} gorgées${suffix}`,
      rank: 3,
    };
  }
  if (freqs[0] === 2) {
    const pair = Array.from(counts.entries()).find(([, c]) => c === 2)?.[0] ?? high;
    return {
      label: `Paire de ${pair}`,
      sipsLabel: `2 gorgées${suffix}`,
      rank: 2,
    };
  }
  return {
    label: `Dé haut : ${high}`,
    sipsLabel: `1 gorgée${suffix}`,
    rank: 1,
  };
}

export function evaluate421(
  values: readonly DieValue[],
  difficulty: DifficultyLevel = 'india',
): DiceComboEvaluation {
  if (values.length === 0) {
    return { label: 'Aucun dé', sipsLabel: '—', rank: 0 };
  }
  const sorted = [...values].sort((a, b) => b - a);
  const counts = getValueCounts(values);
  const freqs = Array.from(counts.values()).sort((a, b) => b - a);
  const isSouka = difficulty === 'souka';

  if (sorted.length === 3 && sorted[0] === 4 && sorted[1] === 2 && sorted[2] === 1) {
    return {
      label: '421 !',
      sipsLabel: isSouka ? '7 gorgées' : 'Cul sec !',
      rank: 5,
    };
  }
  if ((freqs[0] ?? 0) >= 3) {
    const face = Array.from(counts.entries()).find(([, c]) => c >= 3)?.[0] ?? sorted[0] ?? 1;
    return {
      label: `Brelan de ${face}`,
      sipsLabel: isSouka ? '5 gorgées' : '8 gorgées',
      rank: 4,
    };
  }
  const asc = [...values].sort((a, b) => a - b);
  const isStraight =
    asc.length >= 3 && asc.every((val, i) => (i === 0 ? true : val === (asc[i - 1] ?? 0) + 1));
  if (isStraight) {
    return {
      label: `Suite (${asc.join('-')})`,
      sipsLabel: isSouka ? '4 gorgées' : '6 gorgées',
      rank: 3,
    };
  }
  if ((freqs[0] ?? 0) === 2) {
    const pair = Array.from(counts.entries()).find(([, c]) => c === 2)?.[0] ?? 1;
    return {
      label: `Paire de ${pair} (${sorted.join('-')})`,
      sipsLabel: isSouka ? '3 gorgées' : '4 gorgées',
      rank: 2,
    };
  }
  return {
    label: `Chiffre : ${sorted.join('-')}`,
    sipsLabel: isSouka ? '2 gorgées' : '3 gorgées',
    rank: 1,
  };
}

export function evaluateJeuDuDe(value: DieValue): string {
  switch (value) {
    case 1:
      return 'Voisin de droite boit';
    case 2:
      return 'Voisin de gauche boit';
    case 3:
      return 'Tu bois';
    case 4:
      return 'Tu distribues 5 gorgées';
    case 5:
      return 'Dernier à lever la main boit';
    case 6:
      return 'Tout le monde boit';
  }
}

export interface PlusMoinsDiceEvaluation {
  readonly total: number;
  readonly previousTotal: number | null;
  readonly diff: number;
  readonly isPair: boolean;
  readonly isTie: boolean;
  readonly direction: 'plus' | 'moins' | 'egal' | null;
}

export function evaluatePlusMoinsDice(
  values: readonly DieValue[],
  previousTotal: number | null,
): PlusMoinsDiceEvaluation {
  const total = sumDice(values);
  const counts = getValueCounts(values);
  const isPair = Array.from(counts.values()).some((c) => c >= 2);
  if (previousTotal === null) {
    return {
      total,
      previousTotal: null,
      diff: 0,
      isPair,
      isTie: false,
      direction: null,
    };
  }
  const diff = Math.abs(total - previousTotal);
  const direction = total > previousTotal ? 'plus' : total < previousTotal ? 'moins' : 'egal';
  return {
    total,
    previousTotal,
    diff,
    isPair,
    isTie: total === previousTotal,
    direction,
  };
}

export interface SimultaneousDiceEvaluation {
  readonly min: DieValue;
  readonly max: DieValue;
  readonly diff: number;
  readonly minIndices: readonly number[];
  readonly maxIndices: readonly number[];
  readonly allSame: boolean;
  readonly hasOneAndSix: boolean;
  readonly sixCount: number;
}

export function evaluateSimultaneousDice(
  values: readonly DieValue[],
): SimultaneousDiceEvaluation {
  if (values.length === 0) {
    return {
      min: 1,
      max: 1,
      diff: 0,
      minIndices: [],
      maxIndices: [],
      allSame: false,
      hasOneAndSix: false,
      sixCount: 0,
    };
  }
  let min: DieValue = values[0] ?? 1;
  let max: DieValue = values[0] ?? 1;
  let sixCount = 0;
  let oneCount = 0;
  for (const val of values) {
    if (val < min) min = val;
    if (val > max) max = val;
    if (val === 6) sixCount += 1;
    if (val === 1) oneCount += 1;
  }
  const minIndices: number[] = [];
  const maxIndices: number[] = [];
  values.forEach((val, index) => {
    if (val === min) minIndices.push(index);
    if (val === max) maxIndices.push(index);
  });
  return {
    min,
    max,
    diff: max - min,
    minIndices,
    maxIndices,
    allSame: min === max && values.length > 1,
    hasOneAndSix: oneCount > 0 && sixCount > 0,
    sixCount,
  };
}

/* ========================================================================== */
/*  Moteur de cartes (52 cartes & Tarot 78 cartes)                            */
/* ========================================================================== */

export type StandardSuit = 'hearts' | 'diamonds' | 'spades' | 'clubs';
export type TabletopCardSuit = StandardSuit | 'trump' | 'excuse';

export const STANDARD_SUITS: readonly StandardSuit[] = ['hearts', 'diamonds', 'spades', 'clubs'];

export const STANDARD_SUIT_LABELS: Readonly<Record<TabletopCardSuit, string>> = {
  hearts: 'Cœur',
  diamonds: 'Carreau',
  spades: 'Pique',
  clubs: 'Trèfle',
  trump: 'Atout',
  excuse: 'Excuse',
};

export interface TabletopCard {
  readonly id: string;
  readonly deck: TabletopDeckType;
  readonly suit: TabletopCardSuit;
  readonly rank: string;
  readonly numericValue: number;
  readonly isRed: boolean;
  readonly isHead: boolean;
}

const STANDARD52_RANKS: ReadonlyArray<{
  readonly rank: string;
  readonly numericValue: number;
  readonly isHead: boolean;
}> = [
  { rank: '2', numericValue: 2, isHead: false },
  { rank: '3', numericValue: 3, isHead: false },
  { rank: '4', numericValue: 4, isHead: false },
  { rank: '5', numericValue: 5, isHead: false },
  { rank: '6', numericValue: 6, isHead: false },
  { rank: '7', numericValue: 7, isHead: false },
  { rank: '8', numericValue: 8, isHead: false },
  { rank: '9', numericValue: 9, isHead: false },
  { rank: '10', numericValue: 10, isHead: false },
  { rank: 'V', numericValue: 11, isHead: true },
  { rank: 'D', numericValue: 12, isHead: true },
  { rank: 'R', numericValue: 13, isHead: true },
  { rank: 'A', numericValue: 14, isHead: true },
];

export const STANDARD52_RANK_ORDER: readonly string[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'V',
  'D',
  'R',
];

const TAROT_SUIT_RANKS: ReadonlyArray<{
  readonly rank: string;
  readonly numericValue: number;
  readonly isHead: boolean;
}> = [
  { rank: '1', numericValue: 1, isHead: false },
  { rank: '2', numericValue: 2, isHead: false },
  { rank: '3', numericValue: 3, isHead: false },
  { rank: '4', numericValue: 4, isHead: false },
  { rank: '5', numericValue: 5, isHead: false },
  { rank: '6', numericValue: 6, isHead: false },
  { rank: '7', numericValue: 7, isHead: false },
  { rank: '8', numericValue: 8, isHead: false },
  { rank: '9', numericValue: 9, isHead: false },
  { rank: '10', numericValue: 10, isHead: false },
  { rank: 'V', numericValue: 11, isHead: true },
  { rank: 'C', numericValue: 12, isHead: true },
  { rank: 'D', numericValue: 13, isHead: true },
  { rank: 'R', numericValue: 14, isHead: true },
];

export function createStandard52Deck(): readonly TabletopCard[] {
  const deck: TabletopCard[] = [];
  for (const suit of STANDARD_SUITS) {
    const isRed = suit === 'hearts' || suit === 'diamonds';
    for (const entry of STANDARD52_RANKS) {
      deck.push({
        id: `standard52:${suit}:${entry.rank}`,
        deck: 'standard52',
        suit,
        rank: entry.rank,
        numericValue: entry.numericValue,
        isRed,
        isHead: entry.isHead,
      });
    }
  }
  return deck;
}

export function createTarot78Deck(): readonly TabletopCard[] {
  const deck: TabletopCard[] = [];
  for (const suit of STANDARD_SUITS) {
    const isRed = suit === 'hearts' || suit === 'diamonds';
    for (const entry of TAROT_SUIT_RANKS) {
      deck.push({
        id: `tarot78:${suit}:${entry.rank}`,
        deck: 'tarot78',
        suit,
        rank: entry.rank,
        numericValue: entry.numericValue,
        isRed,
        isHead: entry.isHead,
      });
    }
  }
  for (let trump = 1; trump <= 21; trump += 1) {
    deck.push({
      id: `tarot78:trump:${trump}`,
      deck: 'tarot78',
      suit: 'trump',
      rank: String(trump),
      numericValue: trump,
      isRed: false,
      isHead: false,
    });
  }
  deck.push({
    id: 'tarot78:excuse:EX',
    deck: 'tarot78',
    suit: 'excuse',
    rank: 'EX',
    numericValue: 0,
    isRed: false,
    isHead: false,
  });
  return deck;
}

export function createDeckForType(deckType: TabletopDeckType): readonly TabletopCard[] {
  return deckType === 'tarot78' ? createTarot78Deck() : createStandard52Deck();
}

export function shuffleTabletopCards(
  cards: readonly TabletopCard[],
  rng: Rng = createDefaultRng(),
): TabletopCard[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const sample = rng();
    const clamped = Number.isFinite(sample) ? Math.min(0.999999999999, Math.max(0, sample)) : 0;
    const j = Math.floor(clamped * (i + 1));
    const current = copy[i];
    const swap = copy[j];
    if (current !== undefined && swap !== undefined) {
      copy[i] = swap;
      copy[j] = current;
    }
  }
  return copy;
}

export function formatTabletopCardLabel(card: TabletopCard): string {
  if (card.suit === 'excuse') return 'Excuse';
  if (card.suit === 'trump') return `Atout ${card.rank}`;
  return `${card.rank} de ${STANDARD_SUIT_LABELS[card.suit]}`;
}

export interface TabletopBoardSlot {
  readonly id: string;
  readonly label: string;
  readonly group?: string;
  readonly row?: number;
  readonly card: TabletopCard;
  readonly faceUp: boolean;
}

export interface HorsesMilestone {
  readonly step: number;
  readonly card: TabletopCard;
  readonly revealed: boolean;
}

export interface HorsesRaceState {
  readonly positions: Readonly<Record<StandardSuit, number>>;
  readonly milestones: readonly HorsesMilestone[];
  readonly lastDrawnCard: TabletopCard | null;
  readonly winnerSuit: StandardSuit | null;
}

export interface CardDuelState {
  readonly cardA: TabletopCard | null;
  readonly cardB: TabletopCard | null;
  readonly revealed: boolean;
}

export interface SecretDealerCardState {
  readonly card: TabletopCard | null;
  readonly revealed: boolean;
}

export interface CardTabletopState {
  readonly slug: TabletopGameSlug;
  readonly difficulty: DifficultyLevel;
  readonly phase: 'playing' | 'finished';
  readonly deckType: TabletopDeckType;
  readonly layout: TabletopCardLayout;
  readonly drawPile: readonly TabletopCard[];
  readonly discardPile: readonly TabletopCard[];
  readonly slots: readonly TabletopBoardSlot[];
  readonly piles: readonly (readonly TabletopCard[])[];
  readonly duel: CardDuelState | null;
  readonly secretCard: SecretDealerCardState | null;
  readonly secretHand: readonly TabletopCard[];
  readonly horses: HorsesRaceState | null;
  readonly tarotPot: readonly TabletopCard[];
  readonly streak: number;
  readonly actionCount: number;
  readonly lastMessage: string | null;
}

const FLOWER_LABELS: readonly string[] = [
  '1 · Pair / Impair',
  '2 · Rouge / Noir',
  '3 · Plus / Moins',
  '4 · Symbole table',
  '5 · Entre / Hors',
  '6 · Symbole',
  '7 · Valeur table',
];

const AUTOBUS_LABELS: readonly string[] = [
  'Palier 1 · Rouge/Noir',
  'Palier 2 · Plus/Moins',
  'Palier 3 · Entre/Ext.',
  'Palier 4 · Famille',
];

function drawWithReshuffle(
  drawPile: readonly TabletopCard[],
  discardPile: readonly TabletopCard[],
  count: number,
  rng: Rng,
): {
  drawn: TabletopCard[];
  drawPile: TabletopCard[];
  discardPile: TabletopCard[];
  reshuffled: boolean;
} {
  let nextDraw = [...drawPile];
  let nextDiscard = [...discardPile];
  const drawn: TabletopCard[] = [];
  let reshuffled = false;

  while (drawn.length < count) {
    if (nextDraw.length === 0) {
      if (nextDiscard.length === 0) {
        break;
      }
      nextDraw = shuffleTabletopCards(nextDiscard, rng);
      nextDiscard = [];
      reshuffled = true;
    }
    const card = nextDraw.shift();
    if (!card) break;
    drawn.push(card);
  }

  return { drawn, drawPile: nextDraw, discardPile: nextDiscard, reshuffled };
}

function buildInitialLayout(
  slug: TabletopGameSlug,
  layout: TabletopCardLayout,
  deckType: TabletopDeckType,
  rng: Rng,
): {
  drawPile: TabletopCard[];
  discardPile: TabletopCard[];
  slots: TabletopBoardSlot[];
  piles: TabletopCard[][];
  duel: CardDuelState | null;
  secretCard: SecretDealerCardState | null;
  secretHand: TabletopCard[];
  horses: HorsesRaceState | null;
  tarotPot: TabletopCard[];
  lastMessage: string | null;
} {
  const fullDeck = createDeckForType(deckType);
  let drawPile = shuffleTabletopCards(fullDeck, rng);
  const discardPile: TabletopCard[] = [];
  let slots: TabletopBoardSlot[] = [];
  let piles: TabletopCard[][] = [];
  let duel: CardDuelState | null = null;
  let secretCard: SecretDealerCardState | null = null;
  let horses: HorsesRaceState | null = null;
  let tarotPot: TabletopCard[] = [];
  let lastMessage: string | null = null;

  switch (layout) {
    case 'flower': {
      slots = FLOWER_LABELS.map((label, idx) => {
        const card = drawPile.shift()!;
        return {
          id: `flower-${idx + 1}`,
          label,
          group: idx === 6 ? 'centre' : 'cercle',
          card,
          faceUp: false,
        };
      });
      lastMessage = 'Touche une carte pour la retourner dans l’ordre (1 à 7).';
      break;
    }
    case 'autobus': {
      slots = AUTOBUS_LABELS.map((label, idx) => {
        const card = drawPile.shift()!;
        return {
          id: `autobus-${idx + 1}`,
          label,
          group: 'autobus',
          card,
          faceUp: false,
        };
      });
      lastMessage = 'Enchaîne les 4 paliers sans erreur.';
      break;
    }
    case 'ligne_verte': {
      for (let i = 0; i < 4; i += 1) {
        slots.push({
          id: `lv-give-${i + 1}`,
          label: `Distribuer ${i + 1}`,
          group: 'distribuer',
          card: drawPile.shift()!,
          faceUp: false,
        });
      }
      for (let i = 0; i < 2; i += 1) {
        slots.push({
          id: `lv-mid-${i + 1}`,
          label: `Centre ${i + 1}`,
          group: 'centre',
          card: drawPile.shift()!,
          faceUp: false,
        });
      }
      for (let i = 0; i < 4; i += 1) {
        slots.push({
          id: `lv-drink-${i + 1}`,
          label: `Boire ${i + 1}`,
          group: 'boire',
          card: drawPile.shift()!,
          faceUp: false,
        });
      }
      lastMessage = 'Retourne les cartes face à face : distribue d’un côté, bois de l’autre.';
      break;
    }
    case 'pyramid': {
      const rowCounts = [1, 2, 3, 4]; // Row 4 (sommet) -> Row 1 (base)
      let seq = 0;
      rowCounts.forEach((count, rowIndex) => {
        const floorNumber = 4 - rowIndex;
        for (let col = 0; col < count; col += 1) {
          seq += 1;
          slots.push({
            id: `pyr-${floorNumber}-${col + 1}`,
            label: `Étage ${floorNumber}`,
            group: `row-${floorNumber}`,
            row: floorNumber,
            card: drawPile.shift()!,
            faceUp: false,
          });
        }
      });
      lastMessage =
        slug === 'traversee-du-desert'
          ? 'Monte étage par étage en évitant les têtes (V, D, R, A).'
          : 'Dévoile la pyramide étage par étage pour lancer les duels.';
      break;
    }
    case 'horses': {
      const nonJacks = fullDeck.filter((card) => card.rank !== 'V');
      drawPile = shuffleTabletopCards(nonJacks, rng);
      const milestones: HorsesMilestone[] = [];
      for (let step = 1; step <= 5; step += 1) {
        milestones.push({
          step,
          card: drawPile.shift()!,
          revealed: false,
        });
      }
      horses = {
        positions: { hearts: 0, diamonds: 0, spades: 0, clubs: 0 },
        milestones,
        lastDrawnCard: null,
        winnerSuit: null,
      };
      lastMessage = 'Faites vos paris sur les 4 valets, puis tirez la première carte.';
      break;
    }
    case 'duel': {
      const cardA = drawPile.shift() ?? null;
      const cardB = drawPile.shift() ?? null;
      duel = { cardA, cardB, revealed: false };
      lastMessage = 'Retourne les 2 cartes pour lancer le duel.';
      break;
    }
    case 'pile': {
      const first = drawPile.shift();
      piles = [first ? [first] : []];
      lastMessage =
        slug === 'double-face'
          ? 'Annonce rouge ou noir avant de piocher.'
          : 'Annonce plus/moins ou rouge/noir avant de piocher.';
      break;
    }
    case 'three_piles': {
      piles = [0, 1, 2].map(() => {
        const card = drawPile.shift();
        return card ? [card] : [];
      });
      lastMessage = 'Choisis une des 3 piles et annonce plus ou moins.';
      break;
    }
    case 'secret_draw': {
      const card = drawPile.shift() ?? null;
      secretCard = { card, revealed: false };
      lastMessage = 'Le croupier regarde la carte secrètement puis répond « plus » ou « moins ».';
      break;
    }
    case 'free': {
      piles = [];
      lastMessage = 'Pioche sur la table ou distribue une main privée.';
      break;
    }
    case 'tarot': {
      tarotPot = [];
      lastMessage = 'Retourne un atout pour lancer la manche ou distribue 3 cartes privées.';
      break;
    }
  }

  return {
    drawPile,
    discardPile,
    slots,
    piles,
    duel,
    secretCard,
    secretHand: [],
    horses,
    tarotPot,
    lastMessage,
  };
}

export function createCardTabletopState(
  slug: TabletopGameSlug,
  difficulty: DifficultyLevel = 'india',
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  const preset = getTabletopPreset(slug, difficulty);
  if (preset.kind !== 'cards') {
    throw new Error(`Le jeu ${slug} n'est pas un jeu de cartes.`);
  }
  const initial = buildInitialLayout(slug, preset.layout, preset.deckType, rng);
  return {
    slug,
    difficulty,
    phase: 'playing',
    deckType: preset.deckType,
    layout: preset.layout,
    ...initial,
    streak: 0,
    actionCount: 0,
  };
}

export function flipBoardSlot(
  state: CardTabletopState,
  slotId: string,
): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const target = state.slots.find((slot) => slot.id === slotId);
  if (!target) {
    return state;
  }
  const nextFaceUp = !target.faceUp;
  let message = `${target.label} : ${formatTabletopCardLabel(target.card)}`;
  if (nextFaceUp && state.slug === 'traversee-du-desert' && target.card.isHead) {
    const floor = target.row ?? 1;
    const sips = state.difficulty === 'india' ? floor * 2 : floor;
    message = `Tête (${formatTabletopCardLabel(target.card)}) ! ${
      state.difficulty === 'nico'
        ? 'Bois l’écart avec la carte précédente.'
        : `Bois ${sips} gorgée${sips > 1 ? 's' : ''}.`
    }`;
  } else if (!nextFaceUp) {
    message = `${target.label} recachée.`;
  }

  return {
    ...state,
    slots: state.slots.map((slot) =>
      slot.id === slotId ? { ...slot, faceUp: nextFaceUp } : slot,
    ),
    actionCount: state.actionCount + 1,
    lastMessage: message,
  };
}

export function redealBoard(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const next = buildInitialLayout(state.slug, state.layout, state.deckType, rng);
  return {
    ...state,
    ...next,
    streak: 0,
    actionCount: state.actionCount + 1,
    lastMessage: 'Nouvelle donne distribuée.',
  };
}

export function drawToPile(
  state: CardTabletopState,
  pileIndex: number,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished' || pileIndex < 0 || pileIndex >= state.piles.length) {
    return state;
  }
  const res = drawWithReshuffle(state.drawPile, state.discardPile, 1, rng);
  const card = res.drawn[0];
  if (!card) {
    return { ...state, lastMessage: 'Plus aucune carte disponible.' };
  }
  const prevPile = state.piles[pileIndex] ?? [];
  const prevTop = prevPile[prevPile.length - 1];
  const nextPiles = state.piles.map((pile, i) => (i === pileIndex ? [...pile, card] : pile));
  const nextStreak = state.streak + 1;

  const warnings: string[] = [];
  if (res.reshuffled) warnings.push('défausse remélangée');
  if (prevTop && prevTop.rank === card.rank) {
    warnings.push('MÊME VALEUR → Cul sec !');
  }
  if (state.slug === 'double-face' && card.rank === 'A') {
    warnings.push('As → 1 shot !');
  }
  const suffix = warnings.length > 0 ? ` · ${warnings.join(' · ')}` : '';
  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    piles: nextPiles,
    streak: nextStreak,
    actionCount: state.actionCount + 1,
    lastMessage: `${formatTabletopCardLabel(card)}${suffix}`,
  };
}

export function clearPile(
  state: CardTabletopState,
  pileIndex: number,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished' || pileIndex < 0 || pileIndex >= state.piles.length) {
    return state;
  }
  const removed = state.piles[pileIndex] ?? [];
  const discarded = [...removed, ...state.discardPile];
  const res = drawWithReshuffle(state.drawPile, discarded, 1, rng);
  const replacement = res.drawn[0];
  const nextPiles = state.piles.map((pile, i) =>
    i === pileIndex ? (replacement ? [replacement] : []) : pile,
  );
  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    piles: nextPiles,
    streak: state.layout === 'pile' ? 0 : state.streak,
    actionCount: state.actionCount + 1,
    lastMessage: `Pile vidée (${removed.length} carte${removed.length > 1 ? 's' : ''}) · nouvelle carte posée.`,
  };
}

export function dealDuelPair(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const previousCards: TabletopCard[] = [];
  if (state.duel?.cardA) previousCards.push(state.duel.cardA);
  if (state.duel?.cardB) previousCards.push(state.duel.cardB);
  const discarded = [...previousCards, ...state.discardPile];
  const res = drawWithReshuffle(state.drawPile, discarded, 2, rng);
  const [cardA = null, cardB = null] = res.drawn;
  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    duel: { cardA, cardB, revealed: false },
    actionCount: state.actionCount + 1,
    lastMessage: res.reshuffled
      ? 'Défausse remélangée · 2 cartes prêtes pour le duel.'
      : '2 cartes prêtes · appuie sur Retourner.',
  };
}

export function revealDuelPair(state: CardTabletopState): CardTabletopState {
  if (state.phase === 'finished' || !state.duel?.cardA || !state.duel.cardB) {
    return state;
  }
  const { cardA, cardB } = state.duel;
  const gap = Math.abs(cardA.numericValue - cardB.numericValue);
  let msg: string;
  if (cardA.numericValue === cardB.numericValue) {
    msg = 'BATAILLE ! Égalité → Cul sec !';
  } else if (cardA.numericValue > cardB.numericValue) {
    msg = `Joueur 1 gagne (écart ${gap} · max ${cardA.numericValue}).`;
  } else {
    msg = `Joueur 2 gagne (écart ${gap} · max ${cardB.numericValue}).`;
  }
  return {
    ...state,
    duel: { ...state.duel, revealed: true },
    actionCount: state.actionCount + 1,
    lastMessage: msg,
  };
}

export function drawSecretDealerCard(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const discarded = state.secretCard?.card
    ? [state.secretCard.card, ...state.discardPile]
    : [...state.discardPile];
  const res = drawWithReshuffle(state.drawPile, discarded, 1, rng);
  const card = res.drawn[0] ?? null;
  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    secretCard: { card, revealed: false },
    actionCount: state.actionCount + 1,
    lastMessage: res.reshuffled
      ? 'Paquet remélangé · nouvelle carte secrète prête.'
      : 'Nouvelle carte secrète prête · maintiens pour regarder.',
  };
}

export function revealSecretDealerCard(state: CardTabletopState): CardTabletopState {
  if (state.phase === 'finished' || !state.secretCard?.card) {
    return state;
  }
  const card = state.secretCard.card;
  const remainingOfRank = state.drawPile.filter((c) => c.rank === card.rank).length;
  const closureNote =
    remainingOfRank === 0 && state.difficulty !== 'souka'
      ? ' · FERMETURE ×2 !'
      : '';
  return {
    ...state,
    secretCard: { card, revealed: true },
    actionCount: state.actionCount + 1,
    lastMessage: `Carte révélée : ${formatTabletopCardLabel(card)}${closureNote}`,
  };
}

export function getRemainingRankCounts(
  state: CardTabletopState,
): Readonly<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const rank of STANDARD52_RANK_ORDER) {
    counts[rank] = 0;
  }
  const hiddenPool =
    state.secretCard && state.secretCard.card && !state.secretCard.revealed
      ? [state.secretCard.card, ...state.drawPile]
      : state.drawPile;
  for (const card of hiddenPool) {
    if (card.deck === 'standard52') {
      counts[card.rank] = (counts[card.rank] ?? 0) + 1;
    }
  }
  return counts;
}

export function drawHorseCard(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished' || !state.horses || state.horses.winnerSuit) {
    return state;
  }
  const res = drawWithReshuffle(state.drawPile, state.discardPile, 1, rng);
  const card = res.drawn[0];
  if (!card || card.suit === 'trump' || card.suit === 'excuse') {
    return { ...state, lastMessage: 'Plus aucune carte à tirer.' };
  }
  const suit = card.suit;
  const nextPositions: Record<StandardSuit, number> = {
    ...state.horses.positions,
    [suit]: Math.min(5, state.horses.positions[suit] + 1),
  };
  let nextMilestones = state.horses.milestones;
  let milestoneMsg = '';

  // Révèle automatiquement la carte palier dès qu'un valet l'atteint.
  const targetMilestone = nextMilestones.find(
    (m) => !m.revealed && m.step === nextPositions[suit],
  );
  if (targetMilestone && state.difficulty !== 'nico') {
    nextMilestones = nextMilestones.map((m) =>
      m.step === targetMilestone.step ? { ...m, revealed: true } : m,
    );
    const mSuit = targetMilestone.card.suit;
    if (mSuit !== 'trump' && mSuit !== 'excuse') {
      nextPositions[mSuit] = Math.min(5, nextPositions[mSuit] + 1);
      milestoneMsg = ` · Palier ${targetMilestone.step} révélé : ${formatTabletopCardLabel(targetMilestone.card)} (+1 ${STANDARD_SUIT_LABELS[mSuit]})`;
    }
  } else if (targetMilestone && state.difficulty === 'nico') {
    nextMilestones = nextMilestones.map((m) =>
      m.step === targetMilestone.step ? { ...m, revealed: true } : m,
    );
    milestoneMsg = ` · Palier ${targetMilestone.step} révélé : ${formatTabletopCardLabel(targetMilestone.card)} (recule un valet au choix)`;
  }

  const winnerSuit =
    STANDARD_SUITS.find((s) => nextPositions[s] >= 5) ?? null;

  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: [card, ...res.discardPile],
    horses: {
      positions: nextPositions,
      milestones: nextMilestones,
      lastDrawnCard: card,
      winnerSuit,
    },
    actionCount: state.actionCount + 1,
    lastMessage: winnerSuit
      ? `Victoire du Valet de ${STANDARD_SUIT_LABELS[winnerSuit]} !`
      : `${formatTabletopCardLabel(card)} → Valet de ${STANDARD_SUIT_LABELS[suit]} avance${milestoneMsg}`,
  };
}

export function stepBackHorse(
  state: CardTabletopState,
  suit: StandardSuit,
): CardTabletopState {
  if (state.phase === 'finished' || !state.horses) {
    return state;
  }
  const current = state.horses.positions[suit];
  if (current <= 0) {
    return state;
  }
  return {
    ...state,
    horses: {
      ...state.horses,
      positions: {
        ...state.horses.positions,
        [suit]: current - 1,
      },
      winnerSuit: null,
    },
    actionCount: state.actionCount + 1,
    lastMessage: `Valet de ${STANDARD_SUIT_LABELS[suit]} recule d’une case.`,
  };
}

export function revealHorseMilestone(
  state: CardTabletopState,
  step: number,
): CardTabletopState {
  if (state.phase === 'finished' || !state.horses) {
    return state;
  }
  const target = state.horses.milestones.find((m) => m.step === step);
  if (!target || target.revealed) {
    return state;
  }
  return {
    ...state,
    horses: {
      ...state.horses,
      milestones: state.horses.milestones.map((m) =>
        m.step === step ? { ...m, revealed: true } : m,
      ),
    },
    actionCount: state.actionCount + 1,
    lastMessage: `Palier ${step} révélé : ${formatTabletopCardLabel(target.card)}`,
  };
}

export function resetHorsesRace(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  return redealBoard(state, rng);
}

export function drawToFreeTable(
  state: CardTabletopState,
  faceUp: boolean,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const res = drawWithReshuffle(state.drawPile, state.discardPile, 1, rng);
  const card = res.drawn[0];
  if (!card) {
    return { ...state, lastMessage: 'Plus aucune carte disponible.' };
  }
  const slot: TabletopBoardSlot = {
    id: `free-${Date.now()}-${state.actionCount + 1}-${card.id}`,
    label: faceUp ? formatTabletopCardLabel(card) : 'Carte cachée',
    group: 'table',
    card,
    faceUp,
  };
  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    slots: [...state.slots, slot],
    actionCount: state.actionCount + 1,
    lastMessage: faceUp
      ? `${formatTabletopCardLabel(card)} posée sur la table.`
      : '1 carte posée face cachée sur la table.',
  };
}

export function discardSlotCard(
  state: CardTabletopState,
  slotId: string,
): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const target = state.slots.find((slot) => slot.id === slotId);
  if (!target) {
    return state;
  }
  return {
    ...state,
    slots: state.slots.filter((slot) => slot.id !== slotId),
    discardPile: [target.card, ...state.discardPile],
    actionCount: state.actionCount + 1,
    lastMessage: `${formatTabletopCardLabel(target.card)} défaussée.`,
  };
}

export function drawToSecretHand(
  state: CardTabletopState,
  count: number,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished' || count <= 0) {
    return state;
  }
  const res = drawWithReshuffle(state.drawPile, state.discardPile, count, rng);
  if (res.drawn.length === 0) {
    return { ...state, lastMessage: 'Plus aucune carte disponible.' };
  }
  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    secretHand: [...state.secretHand, ...res.drawn],
    actionCount: state.actionCount + 1,
    lastMessage: `${res.drawn.length} carte${res.drawn.length > 1 ? 's' : ''} ajoutée${res.drawn.length > 1 ? 's' : ''} à la main secrète.`,
  };
}

export function discardFromSecretHand(
  state: CardTabletopState,
  cardId: string,
): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const target = state.secretHand.find((card) => card.id === cardId);
  if (!target) {
    return state;
  }
  return {
    ...state,
    secretHand: state.secretHand.filter((card) => card.id !== cardId),
    discardPile: [target, ...state.discardPile],
    actionCount: state.actionCount + 1,
    lastMessage: `${formatTabletopCardLabel(target)} défaussée.`,
  };
}

export function clearSecretHandToDiscard(state: CardTabletopState): CardTabletopState {
  if (state.phase === 'finished' || state.secretHand.length === 0) {
    return state;
  }
  return {
    ...state,
    secretHand: [],
    discardPile: [...state.secretHand, ...state.discardPile],
    actionCount: state.actionCount + 1,
    lastMessage: 'Main secrète défaussée.',
  };
}

export function drawTarotTrump(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished' || state.deckType !== 'tarot78') {
    return state;
  }
  let nextDraw = [...state.drawPile];
  let nextDiscard = [...state.discardPile];
  let trumpIndex = nextDraw.findIndex((card) => card.suit === 'trump');
  let reshuffled = false;

  if (trumpIndex === -1) {
    const discardedTrumps = nextDiscard.filter((card) => card.suit === 'trump');
    if (discardedTrumps.length === 0) {
      return {
        ...state,
        lastMessage: 'Tous les atouts sont déjà sur le pot — lance une nouvelle manche.',
      };
    }
    const nonTrumpsDiscard = nextDiscard.filter((card) => card.suit !== 'trump');
    nextDraw = shuffleTabletopCards([...nextDraw, ...discardedTrumps], rng);
    nextDiscard = nonTrumpsDiscard;
    trumpIndex = nextDraw.findIndex((card) => card.suit === 'trump');
    reshuffled = true;
  }

  const [trump] = nextDraw.splice(trumpIndex, 1);
  if (!trump) {
    return state;
  }
  const nextPot = [...state.tarotPot, trump];
  const potTotal = nextPot.reduce((sum, c) => sum + c.numericValue, 0);
  return {
    ...state,
    drawPile: nextDraw,
    discardPile: nextDiscard,
    tarotPot: nextPot,
    actionCount: state.actionCount + 1,
    lastMessage: `${formatTabletopCardLabel(trump)} retourné · pot cumulé : ${potTotal} gorgées${reshuffled ? ' (atouts remélangés)' : ''}.`,
  };
}

export function resetTarotPot(state: CardTabletopState): CardTabletopState {
  if (state.phase === 'finished' || state.deckType !== 'tarot78') {
    return state;
  }
  return {
    ...state,
    discardPile: [...state.tarotPot, ...state.discardPile],
    tarotPot: [],
    actionCount: state.actionCount + 1,
    lastMessage: 'Pot d’atouts remis à zéro.',
  };
}

export function reshuffleFullDeck(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  const next = buildInitialLayout(state.slug, state.layout, state.deckType, rng);
  return {
    ...state,
    ...next,
    streak: 0,
    actionCount: state.actionCount + 1,
    lastMessage: 'Paquet complet remélangé.',
  };
}

export function setCardTabletopDifficulty(
  state: CardTabletopState,
  difficulty: DifficultyLevel,
): CardTabletopState {
  if (state.difficulty === difficulty) {
    return state;
  }
  return { ...state, difficulty };
}

export function finishCardTabletop(state: CardTabletopState): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  return { ...state, phase: 'finished' };
}

export function getTarotPotTotal(state: CardTabletopState): number {
  return state.tarotPot.reduce((sum, card) => sum + card.numericValue, 0);
}
