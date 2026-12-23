import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  HORSE_MAX_BET,
  HORSE_MAX_PLAYERS,
  HORSE_MIN_PLAYERS,
  STANDARD_SUITS,
  isTabletopGameSlug,
  type CardTabletopState,
  type DiceTabletopState,
  type TabletopGameSlug,
} from '@cdi/shared/games';
import type { KeyValueStorage } from '../../lib/storage.js';

export const ACTIVE_TABLETOP_GAME_KEY = 'cdi_tabletop_game_active_v1';
export const TABLETOP_GAME_STATE_PREFIX = 'cdi_tabletop_game_state_v1:';

export interface ActiveTabletopGameRecord {
  readonly slug: TabletopGameSlug;
  readonly difficulty: DifficultyLevel;
  readonly startedAtMs: number;
}

const VALID_DIFFICULTIES = new Set<string>(['souka', 'india', 'nico', 'unique']);
const VALID_CARD_LAYOUTS = new Set<string>([
  'flower',
  'autobus',
  'ligne_verte',
  'pyramid',
  'horses',
  'duel',
  'pile',
  'three_piles',
  'secret_draw',
  'free',
  'tarot',
]);
const VALID_DECK_TYPES = new Set<string>(['standard52', 'tarot78']);
const VALID_SUITS = new Set<string>(['hearts', 'diamonds', 'spades', 'clubs', 'trump', 'excuse']);

function createMemoryFallback(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

const memoryFallback = createMemoryFallback();

function getSessionStorage(override?: KeyValueStorage): KeyValueStorage {
  if (override) {
    return override;
  }
  if (typeof window === 'undefined') {
    return memoryFallback;
  }
  try {
    return window.sessionStorage ?? memoryFallback;
  } catch {
    return memoryFallback;
  }
}

export function getTabletopGameStateKey(slug: TabletopGameSlug): string {
  return `${TABLETOP_GAME_STATE_PREFIX}${slug}`;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function isValidDieValue(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 6;
}

function isValidTabletopCard(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.deck === 'string' &&
    VALID_DECK_TYPES.has(value.deck) &&
    typeof value.suit === 'string' &&
    VALID_SUITS.has(value.suit) &&
    typeof value.rank === 'string' &&
    typeof value.numericValue === 'number' &&
    Number.isFinite(value.numericValue) &&
    typeof value.isRed === 'boolean' &&
    typeof value.isHead === 'boolean'
  );
}

export function isValidActiveTabletopGameRecord(
  value: unknown,
): value is ActiveTabletopGameRecord {
  if (!isPlainRecord(value)) return false;
  return (
    typeof value.slug === 'string' &&
    isTabletopGameSlug(value.slug) &&
    typeof value.difficulty === 'string' &&
    VALID_DIFFICULTIES.has(value.difficulty) &&
    typeof value.startedAtMs === 'number' &&
    Number.isFinite(value.startedAtMs) &&
    value.startedAtMs >= 0
  );
}

export function isValidDiceTabletopState(
  slug: TabletopGameSlug,
  value: unknown,
): value is DiceTabletopState {
  if (!isPlainRecord(value)) return false;
  if (value.slug !== slug) return false;
  if (typeof value.difficulty !== 'string' || !VALID_DIFFICULTIES.has(value.difficulty)) return false;
  if (value.phase !== 'playing' && value.phase !== 'finished') return false;
  if (
    typeof value.diceCount !== 'number' ||
    !Number.isInteger(value.diceCount) ||
    value.diceCount < 1 ||
    value.diceCount > 12
  ) {
    return false;
  }
  if (
    !Array.isArray(value.values) ||
    value.values.length !== value.diceCount ||
    !value.values.every(isValidDieValue)
  ) {
    return false;
  }
  if (
    !Array.isArray(value.locked) ||
    value.locked.length !== value.diceCount ||
    !value.locked.every((item) => typeof item === 'boolean')
  ) {
    return false;
  }
  if (typeof value.cupHidden !== 'boolean' || typeof value.hasRolled !== 'boolean') return false;
  if (typeof value.rollCount !== 'number' || !Number.isFinite(value.rollCount) || value.rollCount < 0) {
    return false;
  }
  if (
    value.previousTotal !== null &&
    (typeof value.previousTotal !== 'number' || !Number.isFinite(value.previousTotal))
  ) {
    return false;
  }
  if (!Array.isArray(value.history)) return false;
  return true;
}

export function isValidCardTabletopState(
  slug: TabletopGameSlug,
  value: unknown,
): value is CardTabletopState {
  if (!isPlainRecord(value)) return false;
  if (value.slug !== slug) return false;
  if (typeof value.difficulty !== 'string' || !VALID_DIFFICULTIES.has(value.difficulty)) return false;
  if (value.phase !== 'playing' && value.phase !== 'finished') return false;
  if (typeof value.deckType !== 'string' || !VALID_DECK_TYPES.has(value.deckType)) return false;
  if (typeof value.layout !== 'string' || !VALID_CARD_LAYOUTS.has(value.layout)) return false;
  if (!Array.isArray(value.drawPile) || !value.drawPile.every(isValidTabletopCard)) return false;
  if (!Array.isArray(value.discardPile) || !value.discardPile.every(isValidTabletopCard)) return false;
  if (!Array.isArray(value.slots)) return false;
  for (const slot of value.slots) {
    if (
      !isPlainRecord(slot) ||
      typeof slot.id !== 'string' ||
      typeof slot.label !== 'string' ||
      typeof slot.faceUp !== 'boolean' ||
      !isValidTabletopCard(slot.card)
    ) {
      return false;
    }
  }
  if (!Array.isArray(value.piles)) return false;
  for (const pile of value.piles) {
    if (!Array.isArray(pile) || !pile.every(isValidTabletopCard)) return false;
  }
  if (!Array.isArray(value.secretHand) || !value.secretHand.every(isValidTabletopCard)) return false;
  if (!Array.isArray(value.tarotPot) || !value.tarotPot.every(isValidTabletopCard)) return false;
  if (typeof value.streak !== 'number' || !Number.isFinite(value.streak) || value.streak < 0) {
    return false;
  }
  if (
    typeof value.actionCount !== 'number' ||
    !Number.isFinite(value.actionCount) ||
    value.actionCount < 0
  ) {
    return false;
  }
  if (value.lastMessage !== null && typeof value.lastMessage !== 'string') return false;
  if (
    value.guessOutcome != null &&
    (!isPlainRecord(value.guessOutcome) ||
      !['win', 'lose', 'cul_sec'].includes(value.guessOutcome.kind as string))
  ) {
    return false;
  }
  if (
    value.dealerHint != null &&
    (!isPlainRecord(value.dealerHint) ||
      typeof value.dealerHint.rank !== 'string' ||
      (value.dealerHint.direction !== 'plus' && value.dealerHint.direction !== 'moins'))
  ) {
    return false;
  }
  if (value.horseBets != null) {
    if (
      !isPlainRecord(value.horseBets) ||
      typeof value.horseBets.locked !== 'boolean' ||
      !Array.isArray(value.horseBets.bets) ||
      value.horseBets.bets.length < HORSE_MIN_PLAYERS ||
      value.horseBets.bets.length > HORSE_MAX_PLAYERS
    ) {
      return false;
    }
    for (const bet of value.horseBets.bets) {
      if (
        !isPlainRecord(bet) ||
        typeof bet.sips !== 'number' ||
        !Number.isInteger(bet.sips) ||
        bet.sips < 1 ||
        bet.sips > HORSE_MAX_BET ||
        (bet.suit !== null && !STANDARD_SUITS.some((suit) => suit === bet.suit))
      ) {
        return false;
      }
    }
  }
  if (
    value.duelSeries != null &&
    (!isPlainRecord(value.duelSeries) ||
      typeof value.duelSeries.lossStreak !== 'number' ||
      typeof value.duelSeries.culSecAtStake !== 'boolean')
  ) {
    return false;
  }
  return true;
}

export function saveActiveTabletopGame(
  record: ActiveTabletopGameRecord,
  storage?: KeyValueStorage,
): void {
  const target = getSessionStorage(storage);
  try {
    target.setItem(ACTIVE_TABLETOP_GAME_KEY, JSON.stringify(record));
  } catch {
    // Tolérance aux pannes si le stockage est plein ou bloqué.
  }
}

export function readActiveTabletopGame(
  storage?: KeyValueStorage,
): ActiveTabletopGameRecord | null {
  const target = getSessionStorage(storage);
  let raw: string | null = null;
  try {
    raw = target.getItem(ACTIVE_TABLETOP_GAME_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidActiveTabletopGameRecord(parsed)) {
      target.removeItem(ACTIVE_TABLETOP_GAME_KEY);
      return null;
    }
    return parsed;
  } catch {
    try {
      target.removeItem(ACTIVE_TABLETOP_GAME_KEY);
    } catch {
      // Ignorer
    }
    return null;
  }
}

export function clearActiveTabletopGame(storage?: KeyValueStorage): void {
  const target = getSessionStorage(storage);
  try {
    target.removeItem(ACTIVE_TABLETOP_GAME_KEY);
  } catch {
    // Ignorer
  }
}

export function saveTabletopGameState<T>(
  slug: TabletopGameSlug,
  state: T,
  storage?: KeyValueStorage,
): void {
  const target = getSessionStorage(storage);
  try {
    target.setItem(getTabletopGameStateKey(slug), JSON.stringify(state));
  } catch {
    // Tolérance aux pannes
  }
}

export function readTabletopGameState<T>(
  slug: TabletopGameSlug,
  validate: (value: unknown) => value is T,
  storage?: KeyValueStorage,
): T | null {
  const target = getSessionStorage(storage);
  const key = getTabletopGameStateKey(slug);
  let raw: string | null = null;
  try {
    raw = target.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!validate(parsed)) {
      target.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    try {
      target.removeItem(key);
    } catch {
      // Ignorer
    }
    return null;
  }
}

export function clearTabletopGameState(
  slug: TabletopGameSlug,
  storage?: KeyValueStorage,
): void {
  const target = getSessionStorage(storage);
  try {
    target.removeItem(getTabletopGameStateKey(slug));
  } catch {
    // Ignorer
  }
}
