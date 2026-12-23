import type { DifficultyLevel } from '@cdi/shared/catalog';
import {
  DICE_TABLE_MAX_PLAYERS,
  DICE_TABLE_MIN_PLAYERS,
  CARD_MAX_PLAYERS,
  CARD_MIN_PLAYERS,
  hasCardPlayers,
  GREEN_LINE_CARDS,
  GREEN_LINE_MAX_PLAYERS,
  GREEN_LINE_MIN_PLAYERS,
  PYRAMID_CARDS,
  PYRAMID_HAND_SIZE,
  PYRAMID_MAX_PLAYERS,
  PYRAMID_MIN_PLAYERS,
  RATO_HAND_SIZE,
  RATO_MAX_PLAYERS,
  RATO_MIN_PLAYERS,
  HORSE_MAX_BET,
  HORSE_MAX_PLAYERS,
  HORSE_MIN_PLAYERS,
  STANDARD_SUITS,
  isTabletopGameSlug,
  type CardTabletopState,
  type DiceTableSlug,
  type DiceTableState,
  type DrunkPyramidState,
  type GreenLineState,
  type RatoState,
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
  'pyramid',
  'horses',
  'duel',
  'pile',
  'three_piles',
  'secret_draw',
  'free',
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

function isCount(value: unknown, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
}

export function isValidDiceTableState(
  slug: DiceTableSlug,
  value: unknown,
): value is DiceTableState {
  if (!isPlainRecord(value) || value.slug !== slug) return false;
  if (typeof value.difficulty !== 'string' || !VALID_DIFFICULTIES.has(value.difficulty)) return false;
  if (value.phase !== 'playing' && value.phase !== 'finished') return false;
  if (
    !Array.isArray(value.scores) ||
    value.scores.length < DICE_TABLE_MIN_PLAYERS ||
    value.scores.length > DICE_TABLE_MAX_PLAYERS ||
    !value.scores.every(
      (score) =>
        isPlainRecord(score) &&
        [score.drunk, score.given, score.shots, score.culSecs].every((entry) => isCount(entry)),
    )
  ) {
    return false;
  }
  const last = value.scores.length - 1;
  const isPlayer = (entry: unknown) => isCount(entry, last);
  const isPlayerOrNull = (entry: unknown) => entry === null || isPlayer(entry);
  const { dice, round421, quintuplo, losses } = value;
  if (!isPlayer(value.turn) || !isCount(value.rollCount)) return false;
  if (!Array.isArray(dice) || !dice.every(isValidDieValue)) return false;
  if (value.verdict !== null && typeof value.verdict !== 'string') return false;
  if (value.baseSips !== 2 && value.baseSips !== 3) return false;
  if (value.startedAtMs !== null && !isCount(value.startedAtMs)) return false;
  if (typeof value.awaitingLastHand !== 'boolean') return false;
  if (!Array.isArray(losses) || losses.length !== last + 1 || !losses.every((n) => isCount(n))) {
    return false;
  }
  if (
    !isPlainRecord(round421) ||
    !['main', 'best', 'worst'].includes(round421.stage as string) ||
    !Array.isArray(round421.queue) ||
    round421.queue.length === 0 ||
    !round421.queue.every(isPlayer) ||
    !Array.isArray(round421.worst) ||
    !round421.worst.every(isPlayer) ||
    !isPlayerOrNull(round421.winner) ||
    (round421.sips !== null && !isCount(round421.sips)) ||
    !Array.isArray(round421.throws) ||
    !round421.throws.every(
      (entry) =>
        isPlainRecord(entry) &&
        isPlayer(entry.player) &&
        Array.isArray(entry.values) &&
        entry.values.length === 3 &&
        entry.values.every(isValidDieValue),
    )
  ) {
    return false;
  }
  if (
    !isPlainRecord(quintuplo) ||
    !['roll', 'announce', 'respond', 'reveal'].includes(quintuplo.step as string) ||
    !isPlayerOrNull(quintuplo.target) ||
    !isCount(quintuplo.pot) ||
    (quintuplo.step !== 'roll' && dice.length !== 5)
  ) {
    return false;
  }
  const { claim } = quintuplo;
  return (
    claim === null ||
    (isPlainRecord(claim) && isCount(claim.rank, 8) && claim.rank > 0 && isValidDieValue(claim.face))
  );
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
  // Une partie d'avant le suivi des joueurs n'en a pas : on repart sur une partie neuve.
  if (hasCardPlayers(slug) && value.players == null) return false;
  if (value.dealerAce !== undefined && value.dealerAce !== 'high' && value.dealerAce !== 'low') {
    return false;
  }
  if (value.players != null) {
    if (
      !isPlainRecord(value.players) ||
      !Array.isArray(value.players.scores) ||
      value.players.scores.length < CARD_MIN_PLAYERS ||
      value.players.scores.length > CARD_MAX_PLAYERS ||
      typeof value.players.turn !== 'number' ||
      !Number.isInteger(value.players.turn) ||
      value.players.turn < 0 ||
      value.players.turn >= value.players.scores.length ||
      !value.players.scores.every(
        (score) =>
          isPlainRecord(score) &&
          Number.isFinite(score.drunk) &&
          Number.isFinite(score.given) &&
          (score.culSecs === undefined || Number.isFinite(score.culSecs)),
      )
    ) {
      return false;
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

function isValidCardScore(value: unknown): boolean {
  return (
    isPlainRecord(value) &&
    [value.drunk, value.given, value.shots ?? 0, value.culSecs ?? 0].every((entry) => isCount(entry))
  );
}

function isCardList(value: unknown, max: number): value is unknown[] {
  return Array.isArray(value) && value.length <= max && value.every(isValidTabletopCard);
}

function hasValidTableBase(value: Record<string, unknown>, min: number, max: number): boolean {
  return (
    (value.phase === 'playing' || value.phase === 'finished') &&
    Array.isArray(value.scores) &&
    value.scores.length >= min &&
    value.scores.length <= max &&
    value.scores.every(isValidCardScore) &&
    isCount(value.moveCount) &&
    (value.verdict === null || typeof value.verdict === 'string')
  );
}

export function isValidGreenLineState(value: unknown): value is GreenLineState {
  if (!isPlainRecord(value) || value.slug !== 'ligne-verte') return false;
  if (!['souka', 'india', 'nico'].includes(value.difficulty as string)) return false;
  if (!hasValidTableBase(value, GREEN_LINE_MIN_PLAYERS, GREEN_LINE_MAX_PLAYERS)) return false;
  const count = (value.scores as unknown[]).length;
  return (
    isCount(value.turn, count - 1) &&
    (value.step === 'answer' || value.step === 'result') &&
    (value.lastCorrect === null || typeof value.lastCorrect === 'boolean') &&
    Array.isArray(value.boards) &&
    value.boards.length === count &&
    value.boards.every(
      (board) =>
        isPlainRecord(board) &&
        isCardList(board.cards, GREEN_LINE_CARDS) &&
        board.cards.length === GREEN_LINE_CARDS &&
        isCount(board.revealed, GREEN_LINE_CARDS),
    )
  );
}

export function isValidRatoState(value: unknown): value is RatoState {
  if (!isPlainRecord(value) || value.slug !== 'le-rato' || value.difficulty !== 'unique') return false;
  if (!hasValidTableBase(value, RATO_MIN_PLAYERS, RATO_MAX_PLAYERS)) return false;
  const count = (value.scores as unknown[]).length;
  const { hands, plays, tied } = value;
  return (
    ['choose', 'tie', 'reveal'].includes(value.step as string) &&
    Array.isArray(hands) &&
    hands.length === count &&
    hands.every((hand) => isCardList(hand, RATO_HAND_SIZE)) &&
    Array.isArray(plays) &&
    plays.length <= count &&
    (value.step !== 'choose' || plays.length < count) &&
    plays.every((cards) => isCardList(cards, RATO_HAND_SIZE)) &&
    isCardList(value.drawPile, 56) &&
    isCardList(value.discardPile, 56) &&
    isCardList(value.trumpPile, 21) &&
    Array.isArray(value.trumps) &&
    value.trumps.length > 0 &&
    value.trumps.every(isValidTabletopCard) &&
    Array.isArray(tied) &&
    tied.every((player) => isCount(player, count - 1)) &&
    (value.winner === null || isCount(value.winner, count - 1))
  );
}

export function isValidDrunkPyramidState(value: unknown): value is DrunkPyramidState {
  if (
    !isPlainRecord(value) ||
    value.slug !== 'pyramide-de-l-ivresse' ||
    value.difficulty !== 'unique' ||
    !hasValidTableBase(value, PYRAMID_MIN_PLAYERS, PYRAMID_MAX_PLAYERS)
  ) {
    return false;
  }
  const last = (value.scores as unknown[]).length - 1;
  const { hands, pyramid, step } = value;
  return (
    Array.isArray(hands) &&
    hands.length === last + 1 &&
    hands.every((hand) => isCardList(hand, PYRAMID_HAND_SIZE)) &&
    isCardList(pyramid, PYRAMID_CARDS) &&
    pyramid.length === PYRAMID_CARDS &&
    isCount(value.current, PYRAMID_CARDS - 1) &&
    isCardList(value.drawPile, 52) &&
    isCardList(value.discardPile, 52) &&
    isCardList(value.attack, PYRAMID_HAND_SIZE) &&
    isCardList(value.defense, PYRAMID_HAND_SIZE) &&
    isCount(value.attacker, last) &&
    ['attack', 'defend', 'confirm', 'role', 'reveal'].includes(step as string) &&
    (step === 'attack' ? value.defender === null : isCount(value.defender, last)) &&
    (step === 'reveal' ? isCount(value.nextAttacker, last) : value.nextAttacker === null) &&
    ['none', 'attack', 'both'].includes(value.shown as string)
  );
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
