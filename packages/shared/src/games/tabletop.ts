import type { DifficultyLevel } from '../catalog/types.js';
import { createDefaultRng, rollDie } from './dice.js';
import type { DieValue, Rng } from './types.js';

/**
 * Moteur pur et client-safe des jeux de dés, de 52 cartes et de tarot (`78 cartes`).
 * Aucune dépendance à `zod`, `node:fs` ni aux noms civils (`INV-7`).
 */

export const TABLETOP_GAME_SLUGS = [
  // Jeux de dés (3)
  '421',
  'jeu-des-des',
  'le-jeu-du-de',
  // Jeux de 52 cartes (12)
  'la-fleure',
  'plu-ou-moin',
  'la-gay-guerre',
  'le-dealeur',
  'l-autobus',
  'traversee-du-desert',
  'double-face',
  'ligne-verte',
  'jeu-des-chevaux',
  'pyramide-de-l-ivresse',
  'plus-ou-moins-version-cartes',
  // Jeu de tarot 78 cartes (1)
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
  | 'pyramid'
  | 'horses'
  | 'duel'
  | 'pile'
  | 'three_piles'
  | 'secret_draw';

export type TabletopDeckType = 'standard52' | 'tarot78';

export interface CardTabletopPreset {
  readonly kind: 'cards';
  readonly deckType: TabletopDeckType;
  readonly layout: TabletopCardLayout;
  readonly showRankTracker?: boolean;
}

/** Jeu de cartes avec son propre moteur (green-line.ts, drunk-pyramid.ts). */
export interface OwnEnginePreset {
  readonly kind: 'own_engine';
  readonly deckType: TabletopDeckType;
}

export type TabletopPreset = DiceTabletopPreset | CardTabletopPreset | OwnEnginePreset;

export function getTabletopPreset(
  slug: TabletopGameSlug,
  difficulty: DifficultyLevel = 'india',
): TabletopPreset {
  switch (slug) {
    case '421':
    case 'jeu-des-des':
    case 'le-jeu-du-de':
      return { kind: 'dice' };
    case 'la-fleure':
      return { kind: 'cards', deckType: 'standard52', layout: 'flower' };
    case 'l-autobus':
      return { kind: 'cards', deckType: 'standard52', layout: 'autobus' };
    case 'ligne-verte':
    case 'pyramide-de-l-ivresse':
      return { kind: 'own_engine', deckType: 'standard52' };
    case 'traversee-du-desert':
      return {
        kind: 'cards',
        deckType: 'standard52',
        layout: 'pyramid',
      };
    case 'jeu-des-chevaux':
      return { kind: 'cards', deckType: 'standard52', layout: 'horses' };
    case 'la-gay-guerre':
      return { kind: 'cards', deckType: 'standard52', layout: 'duel' };
    case 'plu-ou-moin':
      return { kind: 'cards', deckType: 'standard52', layout: 'pile' };
    case 'double-face':
      return { kind: 'cards', deckType: 'standard52', layout: 'pile' };
    case 'plus-ou-moins-version-cartes':
      return { kind: 'cards', deckType: 'standard52', layout: 'three_piles' };
    case 'le-dealeur':
      return {
        kind: 'cards',
        deckType: 'standard52',
        layout: 'secret_draw',
        showRankTracker: true,
      };
  }
}

export function getTabletopCtaLabel(slug: TabletopGameSlug): string {
  const preset = getTabletopPreset(slug);
  if (preset.kind === 'dice') {
    return 'Jouer avec les dés';
  }
  return 'Jouer avec les cartes';
}

export function getTabletopKind(slug: TabletopGameSlug): 'dice' | 'cards' {
  return getTabletopPreset(slug).kind === 'dice' ? 'dice' : 'cards';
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
      label: `Paire de ${pair} + ${sorted.find((value) => value !== pair) ?? pair}`,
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
  /** Plus ou moins : place occupée autour de la carte centrale de sa pile. */
  readonly side?: 'top' | 'bottom';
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
  /** 1 pour les cartes du départ, puis +1 à chaque nouvelle série de 5 cartes. */
  readonly lot?: number;
  /** Nico : 4 cartes entre deux paliers (`step` et `step + 1`), à gauche des cartes paliers. */
  readonly adjacent?: readonly HorsesMilestone[];
  /** Série dont les cartes adjacentes ont déjà été posées : quitter puis reprendre Nico ne redonne aucun choix. */
  readonly adjacentLot?: number;
  /** Nico : choix en attente, un par signe retourné, dans l'ordre. */
  readonly pendingBacks?: readonly HorseBackChoice[];
}

/** Un seul choix pour tous ceux qui ont misé sur le signe retourné, un seul recul. */
export interface HorseBackChoice {
  /** Signe de la carte retournée : leur propre valet, qu'ils ne peuvent pas reculer. */
  readonly suit: StandardSuit;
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
  readonly shots?: number;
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
  readonly horses: HorsesRaceState | null;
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
  horses: HorsesRaceState | null;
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
      lastMessage = 'Monte étage par étage en évitant les têtes (V, D, R, A).';
      break;
    }
    case 'horses': {
      const nonJacks = fullDeck.filter((card) => card.rank !== 'V');
      drawPile = shuffleTabletopCards(nonJacks, rng);
      const milestones: HorsesMilestone[] = [];
      for (let step = 1; step <= HORSE_TRACK_LENGTH; step += 1) {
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
          ? 'Rouge ou noir ? Annonce avant de retourner la carte.'
          : 'Annonce plus/moins ou rouge/noir avant de piocher.';
      break;
    }
    case 'three_piles': {
      piles = [0, 1, 2].map(() => {
        const card = drawPile.shift();
        return card ? [card] : [];
      });
      lastMessage = 'Choisis une place en haut ou en bas, puis annonce plus ou moins.';
      break;
    }
    case 'secret_draw': {
      const card = drawPile.shift() ?? null;
      secretCard = { card, revealed: false };
      lastMessage = 'Le téléphone est le croupier : choisis une valeur, tu as 2 essais.';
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
    horses,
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
  'double-face',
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
              ...(score.shots || gain.shots
                ? { shots: (score.shots ?? 0) + (gain.shots ?? 0) }
                : {}),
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
    throw new Error(`Le jeu ${slug} n'utilise pas la table de cartes commune.`);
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

function isStandardSuit(suit: TabletopCard['suit']): suit is StandardSuit {
  return suit !== 'trump' && suit !== 'excuse';
}

/** Toutes les cartes du côté sont retournées : il faut en poser 5 nouvelles pour continuer. */
export function needsNewHorseCards(state: CardTabletopState): boolean {
  const horses = state.horses;
  return Boolean(horses && !horses.winnerSuit && horses.milestones.every((entry) => entry.revealed));
}

export function drawHorseCard(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  const horses = state.horses;
  if (state.phase === 'finished' || !horses || horses.winnerSuit) return state;
  if (needsNewHorseCards(state) || (horses.pendingBacks ?? []).length > 0) return state;
  const res = drawWithReshuffle(state.drawPile, state.discardPile, 1, rng);
  const card = res.drawn[0];
  if (!card || !isStandardSuit(card.suit)) {
    return { ...state, lastMessage: 'Plus aucune carte à tirer.' };
  }
  const isFirstLot = (horses.lot ?? 1) === 1;
  const positions: Record<StandardSuit, number> = { ...horses.positions };
  let milestones = horses.milestones;
  let adjacent = horses.adjacent ?? [];
  let winnerSuit: StandardSuit | null = null;
  const bets = state.horseBets?.locked ? state.horseBets.bets : [];
  const drinks = bets.map(() => 0);
  const opened: StandardSuit[] = [];
  const parts: string[] = [];

  let mover: StandardSuit | null = card.suit;
  let hasTurnedNext = false;
  while (mover) {
    const suit: StandardSuit = mover;
    const step: number = positions[suit] + 1;
    positions[suit] = step;
    mover = null;
    if (step >= HORSE_FINISH_STEP) {
      parts.push(`Valet de ${STANDARD_SUIT_LABELS[suit]} à l’arrivée`);
      winnerSuit = suit;
      break;
    }
    parts.push(`Valet de ${STANDARD_SUIT_LABELS[suit]} au palier ${step}`);
    if (state.difficulty !== 'souka') {
      bets.forEach((bet, index) => {
        if (bet.suit && bet.suit !== suit) drinks[index] = (drinks[index] ?? 0) + step;
      });
    }
    // Premières cartes : un valet retourne celle qu'il atteint, ce qui peut en faire avancer un autre.
    // Séries suivantes : une carte par tour, du palier 1 au 5.
    const milestone: HorsesMilestone | undefined = isFirstLot
      ? milestones.find((entry) => !entry.revealed && entry.step === step)
      : hasTurnedNext
        ? undefined
        : milestones.find((entry) => !entry.revealed);
    if (!milestone) break;
    hasTurnedNext = true;
    milestones = milestones.map((entry) =>
      entry.step === milestone.step ? { ...entry, revealed: true } : entry,
    );
    parts.push(`Carte palier ${milestone.step} : ${formatTabletopCardLabel(milestone.card)}`);
    if (state.difficulty === 'nico') {
      const isOpen = (at: number) => milestones.some((entry) => entry.step === at && entry.revealed);
      adjacent = adjacent.map((entry) => {
        if (entry.revealed || !isOpen(entry.step) || !isOpen(entry.step + 1)) return entry;
        parts.push(`Carte adjacente : ${formatTabletopCardLabel(entry.card)}`);
        if (isStandardSuit(entry.card.suit)) opened.push(entry.card.suit);
        return { ...entry, revealed: true };
      });
    }
    if (isStandardSuit(milestone.card.suit)) mover = milestone.card.suit;
  }

  const drinkers = drinks.flatMap((sips, index) =>
    sips > 0 ? [`J${index + 1} boit ${sips}`] : [],
  );
  if (drinkers.length > 0) parts.push(drinkers.join(', '));
  if (winnerSuit) parts.push('Victoire !');
  const pendingBacks = winnerSuit ? [] : getHorseBackChoices(bets, positions, opened);

  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: [card, ...res.discardPile],
    horses: {
      ...horses,
      positions,
      milestones,
      lastDrawnCard: card,
      winnerSuit,
      adjacent,
      pendingBacks,
    },
    actionCount: state.actionCount + 1,
    lastMessage: parts.join(' · '),
  };
}

/** Nico : un choix par signe retourné sur lequel quelqu'un a misé, où que soit son valet. */
function getHorseBackChoices(
  bets: readonly HorseBet[],
  positions: Readonly<Record<StandardSuit, number>>,
  opened: readonly StandardSuit[],
): HorseBackChoice[] {
  return [...new Set(opened)]
    .filter(
      (suit) =>
        bets.some((bet) => bet.suit === suit) &&
        STANDARD_SUITS.some((other) => other !== suit && positions[other] > 0),
    )
    .map((suit) => ({ suit }));
}

/** Indices des joueurs qui ont misé sur ce valet. */
export function getHorseBackers(state: CardTabletopState, suit: StandardSuit): number[] {
  return getHorseBets(state).bets.flatMap((bet, index) => (bet.suit === suit ? [index] : []));
}

/** Nico : pose les 4 cartes adjacentes. Celles entre deux paliers déjà retournés s'ouvrent aussitôt. */
function withAdjacentHorseCards(state: CardTabletopState, rng: Rng): CardTabletopState {
  const horses = state.horses;
  if (!horses || state.difficulty !== 'nico' || (horses.adjacent ?? []).length > 0) return state;
  const res = drawWithReshuffle(state.drawPile, state.discardPile, HORSE_TRACK_LENGTH - 1, rng);
  const isOpen = (at: number) => horses.milestones.some((entry) => entry.step === at && entry.revealed);
  const lot = horses.lot ?? 1;
  const adjacent = res.drawn.map((card, index) => ({
    step: index + 1,
    card,
    revealed: isOpen(index + 1) && isOpen(index + 2),
  }));
  const opened = adjacent.flatMap(({ card, revealed }) =>
    revealed && isStandardSuit(card.suit) ? [card.suit] : [],
  );
  const bets = state.horseBets?.locked ? state.horseBets.bets : [];
  return {
    ...state,
    drawPile: res.drawPile,
    discardPile: res.discardPile,
    horses: {
      ...horses,
      adjacent,
      adjacentLot: lot,
      pendingBacks:
        horses.winnerSuit || horses.adjacentLot === lot
          ? []
          : getHorseBackChoices(bets, horses.positions, opened),
    },
  };
}

/** Remplace les 5 cartes retournées (et les 4 adjacentes en Nico) par des nouvelles, cachées. */
export function dealNewHorseCards(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  const horses = state.horses;
  if (state.phase === 'finished' || !horses || !needsNewHorseCards(state)) return state;
  if ((horses.pendingBacks ?? []).length > 0) return state;
  const used = [...horses.milestones, ...(horses.adjacent ?? [])].map((entry) => entry.card);
  const res = drawWithReshuffle(
    state.drawPile,
    [...state.discardPile, ...used],
    HORSE_TRACK_LENGTH,
    rng,
  );
  return withAdjacentHorseCards(
    {
      ...state,
      drawPile: res.drawPile,
      discardPile: res.discardPile,
      horses: {
        ...horses,
        milestones: res.drawn.map((card, index) => ({ step: index + 1, card, revealed: false })),
        adjacent: [],
        lot: (horses.lot ?? 1) + 1,
      },
      actionCount: state.actionCount + 1,
      lastMessage: '5 nouvelles cartes : une se retourne à chaque tour, du palier 1 au 5.',
    },
    rng,
  );
}

export const HORSE_BACK_SIPS = 2;

/**
 * Nico : tous ceux qui ont misé sur le signe boivent 2 gorgées chacun et un autre valet recule
 * d'un seul palier, ou ils refusent (`null`).
 */
export function answerHorseBack(
  state: CardTabletopState,
  target: StandardSuit | null,
): CardTabletopState {
  const horses = state.horses;
  const [choice, ...pendingBacks] = horses?.pendingBacks ?? [];
  if (state.phase === 'finished' || !horses || !choice) return state;
  if (target && (target === choice.suit || horses.positions[target] <= 0)) return state;
  const backers = getHorseBackers(state, choice.suit).map((player) => `J${player + 1}`);
  const drink = backers.length > 1 ? `boivent ${HORSE_BACK_SIPS} chacun` : `boit ${HORSE_BACK_SIPS}`;
  return {
    ...state,
    horses: {
      ...horses,
      pendingBacks,
      positions: target
        ? { ...horses.positions, [target]: horses.positions[target] - 1 }
        : horses.positions,
    },
    actionCount: state.actionCount + 1,
    lastMessage: target
      ? `${backers.join(', ')} ${drink} · Valet de ${STANDARD_SUIT_LABELS[target]} recule d’un palier.`
      : 'Personne ne recule.',
  };
}

export const HORSE_TRACK_LENGTH = 5;
/** Case d'arrivée, après le dernier palier de carte : seul un valet qui l'atteint gagne. */
export const HORSE_FINISH_STEP = HORSE_TRACK_LENGTH + 1;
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
export function startHorseRace(
  state: CardTabletopState,
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  const current = getHorseBets(state);
  if (!state.horses || current.locked || current.bets.some((bet) => !bet.suit)) return state;
  return withAdjacentHorseCards(
    {
      ...state,
      horseBets: { ...current, locked: true },
      lastMessage: 'Les mises sont enregistrées : tirez la première carte.',
    },
    rng,
  );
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
  const next = { ...state, difficulty, duelSeries: null };
  if (!state.horses || !state.horseBets?.locked) return next;
  // En pleine course, les cartes adjacentes n'existent qu'en Nico.
  return withAdjacentHorseCards(
    {
      ...next,
      discardPile: [
        ...state.discardPile,
        ...(state.horses.adjacent ?? []).map((entry) => entry.card),
      ],
      horses: { ...state.horses, adjacent: [], pendingBacks: [] },
    },
    createDefaultRng(),
  );
}

export function finishCardTabletop(state: CardTabletopState): CardTabletopState {
  if (state.phase === 'finished') {
    return state;
  }
  return { ...state, phase: 'finished' };
}

/* ========================================================================== */
/*  Annonces arbitrées : Purple, L'autobus, Le dealeur                   */
/* ========================================================================== */

export type PileCall = 'red' | 'black' | 'higher' | 'lower';

export const PILE_CALL_LIMIT = 8;

export type PileSide = 'top' | 'bottom';

export interface PileEnds {
  readonly center: TabletopCard | null;
  /** Dernière carte posée au-dessus du centre, ou `null` si la place est libre. */
  readonly top: TabletopCard | null;
  /** Dernière carte posée en dessous, ou `null` si la place est libre. */
  readonly bottom: TabletopCard | null;
}

export function getPileEnds(pile: readonly TabletopCard[]): PileEnds {
  const [center = null, ...rest] = pile;
  const last = (side: PileSide) => rest.filter((card) => card.side === side).pop() ?? null;
  return { center, top: last('top'), bottom: last('bottom') };
}

/**
 * Plus ou moins : en haut comme en bas, on annonce plus ou moins que la carte déjà posée
 * à cette place, ou que celle du centre si la place est libre.
 */
export function playThreePilesCall(
  state: CardTabletopState,
  pileIndex: number,
  side: PileSide,
  call: 'higher' | 'lower',
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  const pile = state.piles[pileIndex];
  const ends = getPileEnds(pile ?? []);
  const reference = ends[side] ?? ends.center;
  if (state.phase === 'finished' || state.layout !== 'three_piles' || !pile || !reference) {
    return state;
  }

  const res = drawWithReshuffle(state.drawPile, state.discardPile, 1, rng);
  const card = res.drawn[0];
  if (!card) return { ...state, lastMessage: 'Plus de cartes : appuie sur Mélanger.' };
  const label = formatTabletopCardLabel(card);
  const nextPile = [...pile, { ...card, side }];
  const replacePile = (value: readonly TabletopCard[]) =>
    state.piles.map((entry, index) => (index === pileIndex ? value : entry));

  if (isPileCallCorrect(call, card, reference)) {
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
  const isTie = card.numericValue === reference.numericValue && state.difficulty !== 'souka';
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

const DOUBLE_FACE_SOUKA: Readonly<Record<string, number>> = { V: 3, D: 4, R: 5 };

/** Double face : rouge ou noir, une carte chacun. En india, la banque monte de 2 par bonne réponse. */
export function playDoubleFace(
  state: CardTabletopState,
  call: 'red' | 'black',
  rng: Rng = createDefaultRng(),
): CardTabletopState {
  if (state.phase === 'finished' || state.slug !== 'double-face') return state;
  const res = drawWithReshuffle(state.drawPile, state.discardPile, 1, rng);
  const card = res.drawn[0];
  if (!card) return { ...state, lastMessage: 'Plus de cartes : appuie sur Mélanger.' };
  const previous = state.piles[0]?.[state.piles[0].length - 1];
  const player = getCurrentCardPlayer(state);
  const isCorrect = isPileCallCorrect(call, card, card);
  const isIndia = state.difficulty === 'india';
  const isCulSec = state.difficulty !== 'souka' && previous?.rank === card.rank;
  const isShot = !isIndia && !isCulSec && card.rank === 'A';
  const bank = isIndia && isCorrect ? state.streak + 1 : 0;
  const sips = isIndia
    ? Math.max(1, state.streak) * 2
    : state.difficulty === 'nico'
      ? card.numericValue
      : (DOUBLE_FACE_SOUKA[card.rank] ?? 2);

  let gain: Partial<CardPlayerScore> = {};
  let effect: string;
  if (isCulSec) {
    // En India, une erreur vide la banque : le cul sec remplace le cumul.
    if (!isCorrect) gain = { culSecs: 1 };
    effect = `même valeur, ${player} ${isCorrect ? 'distribue un' : 'boit'} cul sec !`;
  } else if (isIndia && isCorrect) {
    effect = `la banque passe à ${formatSips(bank * 2)}.`;
  } else if (isShot) {
    if (!isCorrect) gain = { shots: 1 };
    effect = `${player} ${isCorrect ? 'distribue' : 'boit'} 1 shot.`;
  } else {
    gain = isCorrect ? { given: sips } : { drunk: sips };
    effect = `${player} ${isCorrect ? 'distribue' : 'boit'} ${formatSips(sips)}.`;
  }
  const scored = { ...state, ...scoreCardTurn(state, gain) };
  return {
    ...scored,
    players: advanceCardTurn(scored),
    drawPile: res.drawPile,
    discardPile: [...(state.piles[0] ?? []), ...res.discardPile],
    piles: [[card]],
    streak: bank,
    actionCount: state.actionCount + 1,
    lastMessage: `${formatTabletopCardLabel(card)} : ${isCorrect ? 'bien vu' : 'raté'}, ${effect}`,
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
