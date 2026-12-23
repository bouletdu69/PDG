import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng, rollDie } from './dice.js';
import type { DieValue, Rng } from './types.js';

/**
 * Moteur pur et client-safe des jeux de dés, de 52 cartes et de tarot (`78 cartes`).
 * Aucune dépendance à `zod`, `node:fs` ni aux noms civils (`INV-7`).
 */

export const TABLETOP_GAME_SLUGS = [
  // Jeux de dés (4)
  'le-quintuplo',
  '421',
  'jeu-des-des',
  'le-jeu-du-de',
  // Jeux de 52 cartes (12)
  'la-fleure',
  'plu-ou-moin',
  'la-gay-guerre',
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

export interface DiceTabletopPreset {
  readonly kind: 'dice';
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
    case '421':
    case 'jeu-des-des':
    case 'le-jeu-du-de':
      return { kind: 'dice' };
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
/*  Évaluateurs de dés (moteur : dice-table.ts)                               */
/* ========================================================================== */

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

/** Verdict affiché après une annonce : l'appli dit qui boit, distribue ou passe. */
export interface CardGuessOutcome {
  readonly kind: 'win' | 'lose' | 'cul_sec';
  /** `null` pour un cul sec ou une victoire sans gorgées. */
  readonly sips: number | null;
}

export interface DealerHint {
  readonly rank: string;
  readonly direction: 'plus' | 'moins';
}

export interface DuelSeries {
  readonly lastLoser: 1 | 2 | null;
  readonly lossStreak: number;
  readonly culSecAtStake: boolean;
}

export interface HorseBet {
  readonly suit: StandardSuit | null;
  readonly sips: number;
}

/** Mises de la table (joueur 1 à n), figées au départ de la course. */
export interface HorseBetsState {
  readonly bets: readonly HorseBet[];
  readonly locked: boolean;
}

export interface CardPlayerScore {
  readonly drunk: number;
  readonly given: number;
  readonly culSecs?: number;
}

/** Tour et gorgées de chacun dans les jeux de cartes arbitrés par joueur. */
export interface CardPlayersState {
  readonly turn: number;
  readonly scores: readonly CardPlayerScore[];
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
  readonly guessOutcome?: CardGuessOutcome | null;
  readonly dealerHint?: DealerHint | null;
  readonly duelSeries?: DuelSeries | null;
  readonly horseBets?: HorseBetsState | null;
  readonly players?: CardPlayersState | null;
  /** Le dealeur : As fort (14) ou faible (1), choisi pour toute la partie. */
  readonly dealerAce?: 'high' | 'low';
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
  'Palier 4 · Symbole',
];

function formatSips(count: number): string {
  return `${count} gorgée${count > 1 ? 's' : ''}`;
}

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
      lastMessage = null;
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
      lastMessage = 'Palier 1 : rouge ou noir ?';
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
      lastMessage = 'Chaque joueur choisit son valet et sa mise.';
      break;
    }
    case 'duel': {
      const cardA = drawPile.shift() ?? null;
      const cardB = drawPile.shift() ?? null;
      duel = { cardA, cardB, revealed: false };
      lastMessage = 'Appuie sur Jouer pour retourner 2 cartes.';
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
      lastMessage = 'Le téléphone est le croupier : choisis une valeur, tu as 2 essais.';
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

/* ---------- Joueurs, tours et gorgées des jeux de cartes ---------- */

export const CARD_MIN_PLAYERS = 1;
export const CARD_MAX_PLAYERS = 12;

const CARD_PLAYER_SLUGS = new Set<TabletopGameSlug>([
  'la-fleure',
  'plu-ou-moin',
  'le-dealeur',
  'l-autobus',
  'traversee-du-desert',
  'plus-ou-moins-version-cartes',
]);
const EMPTY_CARD_SCORE: CardPlayerScore = { drunk: 0, given: 0 };
const DEFAULT_CARD_PLAYERS: CardPlayersState = {
  turn: 0,
  scores: [EMPTY_CARD_SCORE, EMPTY_CARD_SCORE],
};

/** Jeux où l'appli suit les tours et compte les gorgées de chacun. */
export function hasCardPlayers(slug: TabletopGameSlug): boolean {
  return CARD_PLAYER_SLUGS.has(slug);
}

export function getCardPlayers(state: CardTabletopState): CardPlayersState {
  return state.players ?? DEFAULT_CARD_PLAYERS;
}

export function hasCardScores(state: CardTabletopState): boolean {
  return getCardPlayers(state).scores.some(
    (score) => score.drunk + score.given + (score.culSecs ?? 0) > 0,
  );
}

/** Les scores des joueurs restants sont gardés : on peut arriver en cours de partie. */
export function setCardPlayerCount(state: CardTabletopState, count: number): CardTabletopState {
  if (!hasCardPlayers(state.slug) || count < CARD_MIN_PLAYERS || count > CARD_MAX_PLAYERS) {
    return state;
  }
  const current = getCardPlayers(state);
  return {
    ...state,
    players: {
      turn: current.turn < count ? current.turn : 0,
      scores: Array.from({ length: count }, (_, i) => current.scores[i] ?? EMPTY_CARD_SCORE),
    },
  };
}

function getCurrentCardPlayer(state: CardTabletopState): string {
  return `Joueur ${getCardPlayers(state).turn + 1}`;
}

function scoreCardTurn(
  state: CardTabletopState,
  gain: Partial<CardPlayerScore>,
): Pick<CardTabletopState, 'players'> {
  const { turn, scores } = getCardPlayers(state);
  return {
    players: {
      turn,
      scores: scores.map((score, index) =>
        index === turn
          ? {
              drunk: score.drunk + (gain.drunk ?? 0),
              given: score.given + (gain.given ?? 0),
              culSecs: (score.culSecs ?? 0) + (gain.culSecs ?? 0),
            }
          : score,
      ),
    },
  };
}

function advanceCardTurn(state: CardTabletopState): CardPlayersState {
  const { turn, scores } = getCardPlayers(state);
  return { turn: (turn + 1) % scores.length, scores };
}

/** Nouvelle donne : la main passe si le tour est fini (à l'autobus, seulement après un 4 sur 4). */
function passFinishedTurn(state: CardTabletopState): Pick<CardTabletopState, 'players'> {
  const kind = state.guessOutcome?.kind;
  const isOver =
    state.layout === 'autobus'
      ? kind === 'win'
      : (state.layout === 'secret_draw' || state.slug === 'traversee-du-desert') && Boolean(kind);
  return isOver ? { players: advanceCardTurn(state) } : {};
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
    ...(hasCardPlayers(slug) ? { players: DEFAULT_CARD_PLAYERS } : {}),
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
    ...passFinishedTurn(state),
    guessOutcome: null,
    dealerHint: null,
    duelSeries: null,
    horseBets: state.horseBets ? { ...state.horseBets, locked: false } : null,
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
    guessOutcome: null,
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
  const series: DuelSeries = state.duelSeries ?? {
    lastLoser: null,
    lossStreak: 0,
    culSecAtStake: false,
  };
  const reveal = (duelSeries: DuelSeries, lastMessage: string): CardTabletopState => ({
    ...state,
    duel: { cardA, cardB, revealed: true },
    duelSeries,
    actionCount: state.actionCount + 1,
    lastMessage,
  });

  if (cardA.numericValue === cardB.numericValue) {
    return state.difficulty === 'souka'
      ? reveal(series, 'Bataille ! Égalité, on rejoue.')
      : reveal(
          { ...series, culSecAtStake: true },
          'BATAILLE ! Cul sec en jeu : le prochain perdant le prend.',
        );
  }

  const loser: 1 | 2 = cardA.numericValue < cardB.numericValue ? 1 : 2;
  const lossStreak = series.lastLoser === loser ? series.lossStreak + 1 : 1;
  const nextSeries: DuelSeries = { lastLoser: loser, lossStreak, culSecAtStake: false };
  if (series.culSecAtStake) {
    return reveal(nextSeries, `Joueur ${loser} perd la bataille : cul sec !`);
  }
  const high = Math.max(cardA.numericValue, cardB.numericValue);
  const gap = Math.abs(cardA.numericValue - cardB.numericValue);
  const sips =
    state.difficulty === 'souka' ? 1 + lossStreak : state.difficulty === 'nico' ? high : gap;
  const streakNote =
    state.difficulty === 'souka' && lossStreak > 1 ? ` (${lossStreak} défaites d’affilée)` : '';
  return reveal(nextSeries, `Joueur ${loser} boit ${formatSips(sips)}${streakNote}.`);
}

/** Un seul geste : distribue si besoin, puis retourne les 2 cartes et donne le verdict. */
export function playDuelRound(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  return revealDuelPair(state.duel?.revealed ? dealDuelPair(state, rng) : state);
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
    ...passFinishedTurn(state),
    secretCard: { card, revealed: false },
    guessOutcome: null,
    dealerHint: null,
    actionCount: state.actionCount + 1,
    lastMessage: res.reshuffled
      ? 'Paquet remélangé · nouvelle carte à deviner.'
      : 'Nouvelle carte à deviner.',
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
  const positions: Record<StandardSuit, number> = { ...state.horses.positions };
  let milestones = state.horses.milestones;
  let winnerSuit: StandardSuit | null = null;
  const bets = state.horseBets?.locked ? state.horseBets.bets : [];
  const drinks = bets.map(() => 0);
  const parts: string[] = [];

  // Un valet qui atteint un palier caché le retourne, ce qui peut en faire avancer un autre.
  let mover: StandardSuit | null = card.suit;
  while (mover) {
    const suit: StandardSuit = mover;
    const step: number = positions[suit] + 1;
    positions[suit] = step;
    mover = null;
    parts.push(`Valet de ${STANDARD_SUIT_LABELS[suit]} au palier ${step}`);
    if (state.difficulty !== 'souka') {
      bets.forEach((bet, index) => {
        if (bet.suit && bet.suit !== suit) drinks[index] = (drinks[index] ?? 0) + step;
      });
    }
    if (step >= HORSE_TRACK_LENGTH) {
      winnerSuit = suit;
      // La carte de l'arrivée se dévoile, sans effet sur la course.
      milestones = milestones.map((entry) =>
        entry.step === step ? { ...entry, revealed: true } : entry,
      );
      break;
    }
    const milestone: HorsesMilestone | undefined = milestones.find(
      (entry) => !entry.revealed && entry.step === step,
    );
    if (!milestone) break;
    milestones = milestones.map((entry) =>
      entry.step === step ? { ...entry, revealed: true } : entry,
    );
    const label = formatTabletopCardLabel(milestone.card);
    if (state.difficulty === 'nico') {
      parts.push(`Carte palier ${label} : 2 gorgées pour reculer un valet`);
    } else if (milestone.card.suit !== 'trump' && milestone.card.suit !== 'excuse') {
      parts.push(`Carte palier ${label}`);
      mover = milestone.card.suit;
    }
  }

  const drinkers = drinks.flatMap((sips, index) =>
    sips > 0 ? [`J${index + 1} boit ${sips}`] : [],
  );
  if (drinkers.length > 0) parts.push(drinkers.join(', '));
  if (winnerSuit) parts.push('Victoire !');

  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: [card, ...res.discardPile],
    horses: { positions, milestones, lastDrawnCard: card, winnerSuit },
    actionCount: state.actionCount + 1,
    lastMessage: parts.join(' · '),
  };
}

export const HORSE_TRACK_LENGTH = 5;
export const HORSE_MAX_BET = 10;
export const HORSE_MIN_PLAYERS = 2;
export const HORSE_MAX_PLAYERS = 12;
const DEFAULT_HORSE_BET: HorseBet = { suit: null, sips: 2 };

export function getHorseBets(state: CardTabletopState): HorseBetsState {
  return (
    state.horseBets ?? {
      bets: Array.from({ length: 4 }, () => DEFAULT_HORSE_BET),
      // Une course commencée avant l'ajout des mises se termine sans mise.
      locked: Boolean(state.horses?.lastDrawnCard),
    }
  );
}

export function setHorsePlayerCount(state: CardTabletopState, count: number): CardTabletopState {
  const current = getHorseBets(state);
  if (current.locked || count < HORSE_MIN_PLAYERS || count > HORSE_MAX_PLAYERS) return state;
  const bets = Array.from({ length: count }, (_, i) => current.bets[i] ?? DEFAULT_HORSE_BET);
  return { ...state, horseBets: { bets, locked: false } };
}

export function setHorseBet(
  state: CardTabletopState,
  playerIndex: number,
  bet: HorseBet,
): CardTabletopState {
  const current = getHorseBets(state);
  if (current.locked || !current.bets[playerIndex]) return state;
  const sips = Math.min(HORSE_MAX_BET, Math.max(1, Math.round(bet.sips)));
  return {
    ...state,
    horseBets: {
      bets: current.bets.map((entry, i) => (i === playerIndex ? { suit: bet.suit, sips } : entry)),
      locked: false,
    },
  };
}

/** Le départ n'est donné que si chaque joueur a choisi un valet. */
export function startHorseRace(state: CardTabletopState): CardTabletopState {
  const current = getHorseBets(state);
  if (!state.horses || current.locked || current.bets.some((bet) => !bet.suit)) return state;
  return {
    ...state,
    horseBets: { ...current, locked: true },
    lastMessage: 'Les mises sont enregistrées : tirez la première carte.',
  };
}

export interface HorseResult {
  readonly player: number;
  readonly sips: number;
  readonly won: boolean;
}

/** À l'arrivée : le gagnant distribue sa mise, les autres boivent la leur. */
export function getHorseResults(state: CardTabletopState): readonly HorseResult[] {
  const winner = state.horses?.winnerSuit;
  if (!winner || !state.horseBets?.locked) return [];
  return state.horseBets.bets.map((bet, index) => ({
    player: index + 1,
    sips: bet.sips,
    won: bet.suit === winner,
  }));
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
    ...passFinishedTurn(state),
    guessOutcome: null,
    dealerHint: null,
    duelSeries: null,
    horseBets: state.horseBets ? { ...state.horseBets, locked: false } : null,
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
  // Un cul sec en jeu ne suit pas dans une variante qui ne le connaît pas.
  return { ...state, difficulty, duelSeries: null };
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

/* ========================================================================== */
/*  Annonces arbitrées : Plu ou moin, L'autobus, Le dealeur                   */
/* ========================================================================== */

export type PileCall = 'red' | 'black' | 'higher' | 'lower';

export const PILE_CALL_LIMIT = 8;

/** Sens engagé d'une pile : libre avec 1 carte, puis imposé par la 2e. */
export function getPileDirection(pile: readonly TabletopCard[]): 'higher' | 'lower' | null {
  const [first, second] = pile;
  if (!first || !second) return null;
  return second.numericValue > first.numericValue ? 'higher' : 'lower';
}

/** Plus ou moins version cartes : une annonce sur l'une des 3 piles. */
export function playThreePilesCall(
  state: CardTabletopState,
  pileIndex: number,
  call: 'higher' | 'lower',
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  const pile = state.piles[pileIndex];
  const top = pile?.[pile.length - 1];
  if (state.phase === 'finished' || state.layout !== 'three_piles' || !pile || !top) return state;
  const direction = getPileDirection(pile);
  if (direction && direction !== call) return state;

  const res = drawWithReshuffle(state.drawPile, state.discardPile, 1, rng);
  const card = res.drawn[0];
  if (!card) return { ...state, lastMessage: 'Plus de cartes : appuie sur Mélanger.' };
  const label = formatTabletopCardLabel(card);
  const nextPile = [...pile, card];
  const replacePile = (value: readonly TabletopCard[]) =>
    state.piles.map((entry, index) => (index === pileIndex ? value : entry));

  if (isPileCallCorrect(call, card, top)) {
    const streak = state.streak + 1;
    const missing = getPileStreakGoal(state.difficulty) - streak;
    return {
      ...state,
      drawPile: res.drawPile,
      discardPile: res.discardPile,
      piles: replacePile(nextPile),
      streak,
      actionCount: state.actionCount + 1,
      lastMessage:
        missing > 0
          ? `${label} : bien vu ! Encore ${missing} avant de pouvoir passer.`
          : `${label} : bien vu ! Tu peux passer ton tour.`,
    };
  }

  const player = getCurrentCardPlayer(state);
  const refill = drawWithReshuffle(res.drawPile, [...nextPile, ...res.discardPile], 1, rng);
  const isTie = card.numericValue === top.numericValue && state.difficulty !== 'souka';
  return {
    ...state,
    drawPile: refill.drawPile,
    discardPile: refill.discardPile,
    piles: replacePile(refill.drawn),
    ...scoreCardTurn(state, isTie ? { culSecs: 1 } : { drunk: nextPile.length }),
    streak: 0,
    actionCount: state.actionCount + 1,
    lastMessage: isTie
      ? `${label} : même valeur, cul sec pour ${player} ! La pile saute.`
      : `${label} : raté ! ${player} boit ${formatSips(nextPile.length)}, la pile saute.`,
  };
}

/** Nombre de cartes justes d'affilée exigé avant de pouvoir passer la main. */
export function getPileStreakGoal(difficulty: DifficultyLevel): number {
  return difficulty === 'nico' ? 5 : 3;
}

function isPileCallCorrect(call: PileCall, card: TabletopCard, previous: TabletopCard): boolean {
  switch (call) {
    case 'red':
      return card.isRed;
    case 'black':
      return !card.isRed;
    case 'higher':
      return card.numericValue > previous.numericValue;
    case 'lower':
      return card.numericValue < previous.numericValue;
  }
}

/** Retourne autant de cartes que d'annonces, puis dit si le joueur boit ou peut passer. */
export function playPileCalls(
  state: CardTabletopState,
  calls: readonly PileCall[],
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  const pile = state.piles[0] ?? [];
  const start = pile[pile.length - 1];
  if (
    state.phase === 'finished' ||
    state.guessOutcome ||
    !start ||
    calls.length === 0 ||
    calls.length > PILE_CALL_LIMIT
  ) {
    return state;
  }
  if (state.drawPile.length + state.discardPile.length < calls.length) {
    return { ...state, lastMessage: 'Plus assez de cartes : vide la pile pour continuer.' };
  }
  const res = drawWithReshuffle(state.drawPile, state.discardPile, calls.length, rng);
  const nextPile = [...pile, ...res.drawn];

  let failed = false;
  let tied = false;
  let previous = start;
  res.drawn.forEach((card, index) => {
    const call = calls[index];
    if (call && !failed && !tied && !isPileCallCorrect(call, card, previous)) {
      const isTie =
        (call === 'higher' || call === 'lower') && card.numericValue === previous.numericValue;
      if (isTie) tied = true;
      else failed = true;
    }
    previous = card;
  });

  const base: CardTabletopState = {
    ...state,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    piles: [nextPile],
    actionCount: state.actionCount + 1,
  };
  if (tied) {
    return {
      ...base,
      ...scoreCardTurn(state, { culSecs: 1 }),
      streak: 0,
      guessOutcome: { kind: 'cul_sec', sips: null },
      lastMessage: `Égalité : cul sec pour ${getCurrentCardPlayer(state)}, qui repart de zéro !`,
    };
  }
  if (failed) {
    return {
      ...base,
      ...scoreCardTurn(state, { drunk: nextPile.length }),
      streak: 0,
      guessOutcome: { kind: 'lose', sips: nextPile.length },
      lastMessage: `Raté ! ${getCurrentCardPlayer(state)} boit ${formatSips(nextPile.length)}, puis rejoue.`,
    };
  }
  const streak = state.streak + calls.length;
  const missing = getPileStreakGoal(state.difficulty) - streak;
  return {
    ...base,
    streak,
    lastMessage:
      missing > 0
        ? `Bien vu ! Encore ${missing} carte${missing > 1 ? 's' : ''} avant de pouvoir passer.`
        : 'Bien vu ! Tu peux passer ton tour ou continuer.',
  };
}

/** Le joueur suivant garde la pile, mais sa série repart de zéro. */
export function passPileTurn(state: CardTabletopState): CardTabletopState {
  if (
    state.phase === 'finished' ||
    state.guessOutcome ||
    state.streak < getPileStreakGoal(state.difficulty)
  ) {
    return state;
  }
  return {
    ...state,
    players: advanceCardTurn(state),
    streak: 0,
    actionCount: state.actionCount + 1,
    lastMessage:
      state.layout === 'three_piles' ? 'Tour passé, les piles restent.' : 'Tour passé, la pile reste.',
  };
}

export type AutobusAnswer =
  | 'red'
  | 'black'
  | 'higher'
  | 'lower'
  | 'between'
  | 'outside'
  | StandardSuit;

const AUTOBUS_ANSWERS: readonly (readonly AutobusAnswer[])[] = [
  ['red', 'black'],
  ['higher', 'lower'],
  ['between', 'outside'],
  STANDARD_SUITS,
];

const AUTOBUS_QUESTIONS: readonly string[] = [
  'Palier 1 : rouge ou noir ?',
  'Palier 2 : plus ou moins ?',
  'Palier 3 : entre ou extérieur ?',
  'Palier 4 : quel symbole ?',
];

/** Palier en cours (0 à 3), ou `null` si la ligne est terminée. */
export function getAutobusStage(state: CardTabletopState): number | null {
  if (state.layout !== 'autobus' || state.guessOutcome) return null;
  const index = state.slots.findIndex((slot) => !slot.faceUp);
  return index === -1 ? null : index;
}

export function getAutobusAnswers(state: CardTabletopState): readonly AutobusAnswer[] {
  const stage = getAutobusStage(state);
  return stage === null ? [] : (AUTOBUS_ANSWERS[stage] ?? []);
}

export function answerAutobus(state: CardTabletopState, answer: AutobusAnswer): CardTabletopState {
  const stage = getAutobusStage(state);
  if (state.phase === 'finished' || stage === null || !getAutobusAnswers(state).includes(answer)) {
    return state;
  }
  const card = state.slots[stage]?.card;
  if (!card) return state;
  const value = card.numericValue;
  const first = state.slots[0]?.card.numericValue ?? value;
  const second = state.slots[1]?.card.numericValue ?? value;
  const low = Math.min(first, second);
  const high = Math.max(first, second);

  let correct = false;
  let tie = false;
  if (stage === 0) {
    correct = card.isRed === (answer === 'red');
  } else if (stage === 1) {
    tie = value === first;
    correct = answer === 'higher' ? value > first : value < first;
  } else if (stage === 2) {
    tie = value === low || value === high;
    correct = answer === 'between' ? value > low && value < high : value < low || value > high;
  } else {
    correct = card.suit === answer;
  }

  const slots = state.slots.map((slot, index) =>
    index === stage ? { ...slot, faceUp: true } : slot,
  );
  const base: CardTabletopState = { ...state, slots, actionCount: state.actionCount + 1 };
  const label = formatTabletopCardLabel(card);
  const player = getCurrentCardPlayer(state);

  if (tie && state.difficulty !== 'souka') {
    return {
      ...base,
      ...scoreCardTurn(state, { culSecs: 1 }),
      guessOutcome: { kind: 'cul_sec', sips: null },
      lastMessage: `${label} : égalité, cul sec pour ${player} ! Retour au palier 1.`,
    };
  }
  if (!correct) {
    const sips =
      state.difficulty === 'nico'
        ? slots
            .slice(0, stage + 1)
            .reduce((sum, slot) => sum + slot.card.numericValue, 0)
        : (stage + 1) * 2;
    return {
      ...base,
      ...scoreCardTurn(state, { drunk: sips }),
      guessOutcome: { kind: 'lose', sips },
      lastMessage: `${label} : raté ! ${player} boit ${formatSips(sips)}. Retour au palier 1.`,
    };
  }
  if (stage === state.slots.length - 1) {
    return {
      ...base,
      guessOutcome: { kind: 'win', sips: null },
      lastMessage: `${label} : 4 sur 4, ${player} descend du bus !`,
    };
  }
  return { ...base, lastMessage: `${label} : bien vu ! ${AUTOBUS_QUESTIONS[stage + 1] ?? ''}` };
}

export type FlowerAnswer = AutobusAnswer | 'even' | 'odd' | 'present' | 'absent';

const FLOWER_ANSWERS: readonly (readonly FlowerAnswer[])[] = [
  ['even', 'odd'],
  ['red', 'black'],
  ['higher', 'lower'],
  ['present', 'absent'],
  ['between', 'outside'],
  STANDARD_SUITS,
  ['present', 'absent'],
];

const FLOWER_SOUKA_SIPS: readonly number[] = [1, 2, 3, 4, 6, 8, 10];

/** Carte à annoncer (0 à 6), ou `null` si la fleur est terminée. */
export function getFlowerStage(state: CardTabletopState): number | null {
  if (state.layout !== 'flower') return null;
  const index = state.slots.findIndex((slot) => !slot.faceUp);
  return index === -1 ? null : index;
}

export function getFlowerAnswers(state: CardTabletopState): readonly FlowerAnswer[] {
  const stage = getFlowerStage(state);
  return stage === null ? [] : (FLOWER_ANSWERS[stage] ?? []);
}

function isFlowerAnswerCorrect(
  cards: readonly TabletopCard[],
  stage: number,
  answer: FlowerAnswer,
): boolean {
  const card = cards[stage];
  if (!card) return false;
  const value = card.numericValue;
  const before = cards.slice(0, stage);
  const valueAt = (index: number) => cards[index]?.numericValue ?? value;
  switch (stage) {
    case 0:
      return (value % 2 === 0) === (answer === 'even');
    case 1:
      return card.isRed === (answer === 'red');
    case 2:
      return answer === 'higher' ? value > valueAt(1) : value < valueAt(1);
    case 3:
      return before.some((entry) => entry.suit === card.suit) === (answer === 'present');
    case 4: {
      const low = Math.min(valueAt(2), valueAt(3));
      const high = Math.max(valueAt(2), valueAt(3));
      return answer === 'between' ? value > low && value < high : value < low || value > high;
    }
    case 5:
      return card.suit === answer;
    default:
      return before.some((entry) => entry.rank === card.rank) === (answer === 'present');
  }
}

function getFlowerSips(
  difficulty: DifficultyLevel,
  cards: readonly TabletopCard[],
  stage: number,
): number {
  const value = cards[stage]?.numericValue ?? 0;
  if (difficulty === 'nico') return value;
  if (difficulty === 'india') return Math.abs(value - (cards[stage - 1]?.numericValue ?? 0));
  return FLOWER_SOUKA_SIPS[stage] ?? 0;
}

/** Retourne la carte annoncée : bonne réponse, le joueur distribue ; sinon il boit. */
export function answerFlower(state: CardTabletopState, answer: FlowerAnswer): CardTabletopState {
  const stage = getFlowerStage(state);
  if (state.phase === 'finished' || stage === null || !getFlowerAnswers(state).includes(answer)) {
    return state;
  }
  const cards = state.slots.map((slot) => slot.card);
  const card = cards[stage];
  if (!card) return state;
  const correct = isFlowerAnswerCorrect(cards, stage, answer);
  const sips = getFlowerSips(state.difficulty, cards, stage);
  const player = getCurrentCardPlayer(state);
  const verdict =
    sips === 0
      ? `${correct ? 'bien vu' : 'raté'}, mais 0 gorgée en jeu.`
      : correct
        ? `bien vu ! ${player} distribue ${formatSips(sips)}.`
        : `raté ! ${player} boit ${formatSips(sips)}.`;
  return {
    ...state,
    slots: state.slots.map((slot, index) => (index === stage ? { ...slot, faceUp: true } : slot)),
    ...scoreCardTurn(state, correct ? { given: sips } : { drunk: sips }),
    guessOutcome: { kind: correct ? 'win' : 'lose', sips },
    actionCount: state.actionCount + 1,
    lastMessage: `${formatTabletopCardLabel(card)} : ${verdict}`,
  };
}

/** Fleur terminée : nouvelle fleur pour le joueur suivant, les scores continuent. */
export function nextFlowerPlayer(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished' || state.layout !== 'flower' || getFlowerStage(state) !== null) {
    return state;
  }
  return {
    ...redealBoard(state, rng),
    players: advanceCardTurn(state),
    lastMessage: null,
  };
}

function getDealerRankValue(state: CardTabletopState, rank: string): number | null {
  if (rank === 'A' && state.dealerAce === 'low') return 1;
  return STANDARD52_RANKS.find((entry) => entry.rank === rank)?.numericValue ?? null;
}

/** Le choix vaut pour toute la partie : il se ferme dès la première annonce. */
export function canSetDealerAce(state: CardTabletopState): boolean {
  return (
    state.phase === 'playing' &&
    state.layout === 'secret_draw' &&
    !state.dealerHint &&
    !state.guessOutcome &&
    getCardPlayers(state).turn === 0 &&
    !hasCardScores(state)
  );
}

export function setDealerAce(state: CardTabletopState, ace: 'high' | 'low'): CardTabletopState {
  return canSetDealerAce(state) ? { ...state, dealerAce: ace } : state;
}

/** Valeurs encore possibles : présentes dans le paquet et compatibles avec l'indice. */
export function getDealerChoices(state: CardTabletopState): readonly string[] {
  if (state.guessOutcome || !state.secretCard?.card || state.secretCard.revealed) return [];
  const counts = getRemainingRankCounts(state);
  const hint = state.dealerHint ?? null;
  const hintValue = hint ? getDealerRankValue(state, hint.rank) : null;
  return STANDARD52_RANKS.filter((entry) => {
    if ((counts[entry.rank] ?? 0) === 0) return false;
    if (!hint || hintValue === null) return true;
    const value = getDealerRankValue(state, entry.rank) ?? entry.numericValue;
    return hint.direction === 'plus' ? value > hintValue : value < hintValue;
  }).map((entry) => entry.rank);
}

export function guessDealerCard(state: CardTabletopState, rank: string): CardTabletopState {
  const card = state.secretCard?.card;
  const guessed = getDealerRankValue(state, rank);
  if (
    state.phase === 'finished' ||
    !card ||
    guessed === null ||
    !getDealerChoices(state).includes(rank)
  ) {
    return state;
  }
  const isSecondTry = Boolean(state.dealerHint);
  const cardValue = getDealerRankValue(state, card.rank) ?? card.numericValue;
  const player = getCurrentCardPlayer(state);
  const base: CardTabletopState = { ...state, actionCount: state.actionCount + 1 };

  if (card.rank !== rank && !isSecondTry) {
    const direction = cardValue > guessed ? 'plus' : 'moins';
    return {
      ...base,
      dealerHint: { rank, direction },
      lastMessage: `Ce n’est pas ${rank} : c’est ${direction}. Dernier essai !`,
    };
  }

  const revealed = { card, revealed: true };
  const label = formatTabletopCardLabel(card);
  if (card.rank !== rank) {
    const sips = Math.abs(cardValue - guessed);
    return {
      ...base,
      ...scoreCardTurn(state, { drunk: sips }),
      secretCard: revealed,
      guessOutcome: { kind: 'lose', sips },
      lastMessage: `${label} : raté ! ${player} boit ${formatSips(sips)}.`,
    };
  }

  const closesRank =
    state.difficulty !== 'souka' && !state.drawPile.some((entry) => entry.rank === card.rank);
  const sips = closesRank
    ? cardValue * 2
    : state.difficulty === 'nico'
      ? cardValue
      : isSecondTry
        ? 5
        : 10;
  return {
    ...base,
    ...scoreCardTurn(state, { given: sips }),
    secretCard: revealed,
    guessOutcome: { kind: 'win', sips },
    lastMessage: `${label} : trouvé ! ${player} distribue ${formatSips(sips)}${closesRank ? ' (fermeture ×2)' : ''}.`,
  };
}

/** Cartes jouables de la Traversée : tout le 1er étage, puis les 2 cartes adjacentes. */
export function getDesertChoices(state: CardTabletopState): readonly string[] {
  if (state.phase === 'finished' || state.guessOutcome) return [];
  const last = getDesertLastSlot(state);
  const floor = (last?.row ?? 0) + 1;
  const row = state.slots.filter((slot) => slot.row === floor);
  if (!last) return row.map((slot) => slot.id);
  const column = state.slots
    .filter((slot) => slot.row === last.row)
    .findIndex((slot) => slot.id === last.id);
  return row
    .filter((_, index) => index === column - 1 || index === column)
    .map((slot) => slot.id);
}

function getDesertLastSlot(state: CardTabletopState): TabletopBoardSlot | null {
  return state.slots.reduce<TabletopBoardSlot | null>(
    (best, slot) => (slot.faceUp && (slot.row ?? 0) > (best?.row ?? 0) ? slot : best),
    null,
  );
}

export function climbDesert(state: CardTabletopState, slotId: string): CardTabletopState {
  const slot = state.slots.find((entry) => entry.id === slotId);
  if (!slot || !getDesertChoices(state).includes(slotId)) return state;
  const previous = getDesertLastSlot(state);
  const floor = slot.row ?? 1;
  const top = Math.max(...state.slots.map((entry) => entry.row ?? 0));
  const label = formatTabletopCardLabel(slot.card);
  const base: CardTabletopState = {
    ...state,
    slots: state.slots.map((entry) => (entry.id === slotId ? { ...entry, faceUp: true } : entry)),
    actionCount: state.actionCount + 1,
  };
  if (slot.card.isHead) {
    const sips =
      state.difficulty === 'nico'
        ? Math.max(1, slot.card.numericValue - (previous?.card.numericValue ?? 0))
        : state.difficulty === 'india'
          ? floor * 2
          : floor;
    return {
      ...base,
      ...scoreCardTurn(state, { drunk: sips }),
      guessOutcome: { kind: 'lose', sips },
      lastMessage: `${label} : une tête ! ${getCurrentCardPlayer(state)} boit ${formatSips(sips)}.`,
    };
  }
  if (floor === top) {
    return {
      ...base,
      guessOutcome: { kind: 'win', sips: null },
      lastMessage: `${label} : ${getCurrentCardPlayer(state)} a traversé le désert !`,
    };
  }
  return { ...base, lastMessage: `${label} : ça passe ! Choisis une carte de l’étage ${floor + 1}.` };
}
