import { useEffect, useRef, useState } from 'react';
import type { DifficultyLevel } from '@cdi/shared/catalog';
import { isValidKinitoScore, type SupportedLocalGameSlug } from '@cdi/shared/games';
import type { KeyValueStorage } from '../../lib/storage.js';
import { isSupportedLocalGameSlug } from './localGameRegistry.js';

export const ACTIVE_LOCAL_GAME_KEY = 'cdi_local_game_active_v1';
export const LOCAL_GAME_STATE_PREFIX = 'cdi_local_game_state_v1:';

export interface ActiveLocalGameRecord {
  readonly slug: SupportedLocalGameSlug;
  readonly difficulty: DifficultyLevel;
  readonly startedAtMs: number;
}

const VALID_DIFFICULTIES = new Set<string>(['souka', 'india', 'nico', 'unique']);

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

export function getLocalGameStateKey(slug: SupportedLocalGameSlug): string {
  return `${LOCAL_GAME_STATE_PREFIX}${slug}`;
}

export function isValidActiveLocalGameRecord(value: unknown): value is ActiveLocalGameRecord {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.slug === 'string' &&
    isSupportedLocalGameSlug(candidate.slug) &&
    typeof candidate.difficulty === 'string' &&
    VALID_DIFFICULTIES.has(candidate.difficulty) &&
    typeof candidate.startedAtMs === 'number' &&
    Number.isFinite(candidate.startedAtMs) &&
    candidate.startedAtMs >= 0
  );
}

export function saveActiveLocalGame(
  record: ActiveLocalGameRecord,
  storage?: KeyValueStorage,
): void {
  const target = getSessionStorage(storage);
  try {
    target.setItem(ACTIVE_LOCAL_GAME_KEY, JSON.stringify(record));
  } catch {
    // Tolérance aux pannes : stockage plein ou bloqué.
  }
}

export function readActiveLocalGame(storage?: KeyValueStorage): ActiveLocalGameRecord | null {
  const target = getSessionStorage(storage);
  let raw: string | null = null;
  try {
    raw = target.getItem(ACTIVE_LOCAL_GAME_KEY);
  } catch {
    return null;
  }
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValidActiveLocalGameRecord(parsed)) {
      try {
        target.removeItem(ACTIVE_LOCAL_GAME_KEY);
      } catch {
        // Ignorer
      }
      return null;
    }
    return parsed;
  } catch {
    try {
      target.removeItem(ACTIVE_LOCAL_GAME_KEY);
    } catch {
      // Ignorer
    }
    return null;
  }
}

export function clearActiveLocalGame(storage?: KeyValueStorage): void {
  const target = getSessionStorage(storage);
  try {
    target.removeItem(ACTIVE_LOCAL_GAME_KEY);
  } catch {
    // Ignorer
  }
}

export function saveLocalGameState<T>(
  slug: SupportedLocalGameSlug,
  state: T,
  storage?: KeyValueStorage,
): void {
  const target = getSessionStorage(storage);
  try {
    target.setItem(getLocalGameStateKey(slug), JSON.stringify(state));
  } catch {
    // Tolérance aux pannes : stockage plein ou bloqué.
  }
}

export function readLocalGameState<T>(
  slug: SupportedLocalGameSlug,
  validate: (value: unknown) => value is T,
  storage?: KeyValueStorage,
): T | null {
  const target = getSessionStorage(storage);
  const key = getLocalGameStateKey(slug);
  let raw: string | null = null;
  try {
    raw = target.getItem(key);
  } catch {
    return null;
  }
  if (!raw) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!validate(parsed)) {
      try {
        target.removeItem(key);
      } catch {
        // Ignorer
      }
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

export function clearLocalGameState(
  slug: SupportedLocalGameSlug,
  storage?: KeyValueStorage,
): void {
  const target = getSessionStorage(storage);
  try {
    target.removeItem(getLocalGameStateKey(slug));
  } catch {
    // Ignorer
  }
}

/**
 * Validateur léger (sans `zod`) vérifiant la structure, les enums, les bornes de dés
 * et les compteurs d'un état de jeu local sérialisé.
 */
export function isPlainStateRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

export function hasNumberField(obj: Record<string, unknown>, key: string): boolean {
  return typeof obj[key] === 'number' && Number.isFinite(obj[key]);
}

export function hasArrayField(obj: Record<string, unknown>, key: string): boolean {
  return Array.isArray(obj[key]);
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isIndexInRange(value: unknown, maxExclusive: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < maxExclusive;
}

function isValidDieValue(value: unknown, maxSides: 6 | 12): boolean {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maxSides
  );
}

function isValidTwoDiceRecord(value: unknown): boolean {
  if (!isPlainStateRecord(value)) {
    return false;
  }
  return (
    isValidDieValue(value.die1, 6) &&
    isValidDieValue(value.die2, 6) &&
    typeof value.score === 'number' &&
    isValidKinitoScore(value.score)
  );
}

function isValidKinitoPenalty(value: unknown): boolean {
  if (!isPlainStateRecord(value)) {
    return false;
  }
  if (value.kind === 'cul_sec') {
    return value.reason === 'kinito' || value.reason === 'faute';
  }
  if (value.kind === 'sips') {
    return (
      isNonNegativeFinite(value.count) &&
      (value.reason === 'normal' || value.reason === 'pair')
    );
  }
  return false;
}

function isValidWizzPenalty(value: unknown): boolean {
  if (!isPlainStateRecord(value) || typeof value.label !== 'string') {
    return false;
  }
  if (value.kind === 'cul_sec') {
    return true;
  }
  if (value.kind === 'sips') {
    return isNonNegativeFinite(value.count);
  }
  return false;
}

function isValidDifficultyForSlug(slug: SupportedLocalGameSlug, value: unknown): boolean {
  if (typeof value !== 'string') {
    return false;
  }
  switch (slug) {
    case 'kinito':
      return value === 'unique';
    case 'chifoudoigt-v2':
      return value === 'india' || value === 'nico';
    case 'precho':
    case 'finito':
    case 'jeu-des-duels':
    case 'chiffou-doigts':
    case 'wizz-wazz-wouzz':
      return value === 'souka' || value === 'india' || value === 'nico';
  }
}

const ALLOWED_PHASES: Readonly<Record<SupportedLocalGameSlug, ReadonlySet<string>>> = {
  kinito: new Set(['ready', 'secret_roll', 'announced', 'revealed', 'finished']),
  precho: new Set(['playing', 'finished']),
  finito: new Set(['rolling', 'kinito_distribution', 'duel', 'round_over', 'finished']),
  'jeu-des-duels': new Set(['rolling', 'choosing_target', 'challenging', 'round_over', 'finished']),
  'chiffou-doigts': new Set(['playing', 'awaiting_penalty_roll', 'round_over', 'finished']),
  'chifoudoigt-v2': new Set(['playing', 'round_over', 'finished']),
  'wizz-wazz-wouzz': new Set(['playing', 'finished']),
};

function isValidStatsArray(
  value: unknown,
  expectedLength: number,
  requiredNumericKeys: readonly string[],
): boolean {
  if (!Array.isArray(value) || value.length !== expectedLength) {
    return false;
  }
  return value.every((entry) => {
    if (!isPlainStateRecord(entry)) {
      return false;
    }
    return requiredNumericKeys.every((key) => isNonNegativeFinite(entry[key]));
  });
}

function isValidDiceList(value: unknown, maxSides: 6 | 12): boolean {
  return Array.isArray(value) && value.every((die) => isValidDieValue(die, maxSides));
}

function isValidRollObject(value: unknown, maxSides: 6 | 12): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (!isPlainStateRecord(value)) {
    return false;
  }
  return (
    isValidDiceList(value.dice, maxSides) &&
    isNonNegativeFinite(value.total) &&
    isNonNegativeFinite(value.sips)
  );
}

export function isValidLocalGameStateShape(
  slug: SupportedLocalGameSlug,
  value: unknown,
): boolean {
  if (!isPlainStateRecord(value)) {
    return false;
  }
  if (!hasNumberField(value, 'playerCount') || !Number.isInteger(value.playerCount)) {
    return false;
  }
  const playerCount = value.playerCount as number;
  if (typeof value.phase !== 'string' || !ALLOWED_PHASES[slug].has(value.phase)) {
    return false;
  }
  if (!isValidDifficultyForSlug(slug, value.difficulty)) {
    return false;
  }

  switch (slug) {
    case 'kinito': {
      if (playerCount < 2 || playerCount > 12) return false;
      if (
        value.previousAnnouncement !== null &&
        value.previousAnnouncement !== undefined &&
        (typeof value.previousAnnouncement !== 'number' ||
          !isValidKinitoScore(value.previousAnnouncement))
      ) {
        return false;
      }
      if (
        value.announcedScore !== null &&
        value.announcedScore !== undefined &&
        (typeof value.announcedScore !== 'number' || !isValidKinitoScore(value.announcedScore))
      ) {
        return false;
      }
      if (value.currentRoll !== null && value.currentRoll !== undefined) {
        if (!isValidTwoDiceRecord(value.currentRoll)) return false;
      }
      if (value.lastResolution !== null && value.lastResolution !== undefined) {
        if (
          !isPlainStateRecord(value.lastResolution) ||
          !isValidTwoDiceRecord(value.lastResolution.actualRoll) ||
          !isIndexInRange(value.lastResolution.loserIndex, playerCount) ||
          !isValidKinitoPenalty(value.lastResolution.penalty) ||
          typeof value.lastResolution.announcedScore !== 'number' ||
          !isValidKinitoScore(value.lastResolution.announcedScore)
        ) {
          return false;
        }
      }
      return (
        isNonNegativeFinite(value.roundNumber) &&
        isIndexInRange(value.announcerIndex, playerCount) &&
        isIndexInRange(value.receiverIndex, playerCount) &&
        isValidStatsArray(value.playerStats, playerCount, ['sips', 'culSec'])
      );
    }
    case 'precho': {
      if (playerCount < 2 || playerCount > 12) return false;
      if (
        value.prechoPlayerIndex !== null &&
        value.prechoPlayerIndex !== undefined &&
        !isIndexInRange(value.prechoPlayerIndex, playerCount)
      ) {
        return false;
      }
      if (value.lastResult !== null && value.lastResult !== undefined) {
        if (
          !isPlainStateRecord(value.lastResult) ||
          !isValidDiceList(value.lastResult.dice, 6)
        ) {
          return false;
        }
      }
      if (!Array.isArray(value.history)) return false;
      for (const entry of value.history) {
        if (!isPlainStateRecord(entry) || !isValidDiceList(entry.dice, 6)) {
          return false;
        }
      }
      return (
        isNonNegativeFinite(value.turnNumber) &&
        isIndexInRange(value.currentPlayerIndex, playerCount) &&
        isNonNegativeFinite(value.totalSipsGiven) &&
        isNonNegativeFinite(value.totalSipsDrunk)
      );
    }
    case 'finito': {
      if (playerCount < 2 || playerCount > 12) return false;
      if (
        !Array.isArray(value.turnQueue) ||
        !value.turnQueue.every((idx) => isIndexInRange(idx, playerCount))
      ) {
        return false;
      }
      if (
        !Array.isArray(value.duelParticipants) ||
        !value.duelParticipants.every((idx) => isIndexInRange(idx, playerCount))
      ) {
        return false;
      }
      if (
        value.loserIndex !== null &&
        value.loserIndex !== undefined &&
        !isIndexInRange(value.loserIndex, playerCount)
      ) {
        return false;
      }
      if (
        value.pendingKinitoFromIndex !== null &&
        value.pendingKinitoFromIndex !== undefined &&
        !isIndexInRange(value.pendingKinitoFromIndex, playerCount)
      ) {
        return false;
      }
      if (
        value.pendingKinitoScore !== null &&
        value.pendingKinitoScore !== undefined &&
        (typeof value.pendingKinitoScore !== 'number' ||
          !isValidKinitoScore(value.pendingKinitoScore))
      ) {
        return false;
      }
      if (
        !Array.isArray(value.kinitoEvents) ||
        !value.kinitoEvents.every(
          (ev) =>
            isPlainStateRecord(ev) &&
            isIndexInRange(ev.fromPlayerIndex, playerCount) &&
            isIndexInRange(ev.toPlayerIndex, playerCount) &&
            typeof ev.score === 'number' &&
            isValidKinitoScore(ev.score),
        )
      ) {
        return false;
      }
      if (!isNonNegativeFinite(value.activeQueuePosition)) return false;
      if (value.lastRoll !== null && value.lastRoll !== undefined) {
        if (
          !isPlainStateRecord(value.lastRoll) ||
          !isValidTwoDiceRecord(value.lastRoll.roll) ||
          !isIndexInRange(value.lastRoll.playerIndex, playerCount)
        ) {
          return false;
        }
      }
      for (const mapKey of ['roundRolls', 'duelRolls'] as const) {
        const rollMap = value[mapKey];
        if (!isPlainStateRecord(rollMap)) return false;
        for (const roll of Object.values(rollMap)) {
          if (!isValidTwoDiceRecord(roll)) return false;
        }
      }
      return (
        isNonNegativeFinite(value.roundNumber) &&
        isValidStatsArray(value.playerStats, playerCount, ['sips', 'culSec', 'kinitosRolled'])
      );
    }
    case 'jeu-des-duels': {
      if (playerCount < 2 || playerCount > 12) return false;
      if (
        !Array.isArray(value.drinkingPlayerIndices) ||
        !value.drinkingPlayerIndices.every((idx) => isIndexInRange(idx, playerCount))
      ) {
        return false;
      }
      if (
        value.loserIndex !== null &&
        value.loserIndex !== undefined &&
        !isIndexInRange(value.loserIndex, playerCount)
      ) {
        return false;
      }
      for (const rollKey of ['lastRoll', 'barRoll'] as const) {
        const roll = value[rollKey];
        if (roll !== null && roll !== undefined && !isValidTwoDiceRecord(roll)) {
          return false;
        }
      }
      return (
        isNonNegativeFinite(value.roundNumber) &&
        isIndexInRange(value.activePlayerIndex, playerCount) &&
        isNonNegativeFinite(value.potSips) &&
        isNonNegativeFinite(value.consecutiveNullRolls) &&
        isValidStatsArray(value.playerStats, playerCount, ['sips', 'culSec'])
      );
    }
    case 'chiffou-doigts':
    case 'chifoudoigt-v2': {
      if (playerCount < 3 || playerCount > 16) return false;
      if (value.variantSlug !== slug) return false;
      if (
        slug === 'chiffou-doigts' &&
        value.difficulty === 'souka' &&
        value.phase === 'awaiting_penalty_roll'
      ) {
        return false;
      }
      const maxDieSides: 6 | 12 =
        slug === 'chiffou-doigts' && value.difficulty === 'nico' ? 12 : 6;
      if (
        !Array.isArray(value.activePlayerIndices) ||
        !value.activePlayerIndices.every((idx) => isIndexInRange(idx, playerCount)) ||
        !Array.isArray(value.eliminatedPlayerIndices) ||
        !value.eliminatedPlayerIndices.every((idx) => isIndexInRange(idx, playerCount))
      ) {
        return false;
      }
      if (
        value.loserIndex !== null &&
        value.loserIndex !== undefined &&
        !isIndexInRange(value.loserIndex, playerCount)
      ) {
        return false;
      }
      if (
        !isValidRollObject(value.tierRoll, maxDieSides) ||
        !isValidRollObject(value.finalRoll, maxDieSides)
      ) {
        return false;
      }
      return (
        isNonNegativeFinite(value.roundNumber) &&
        isValidStatsArray(value.playerStats, playerCount, [
          'exits',
          'losses',
          'sipsDrunk',
          'sipsGiven',
        ])
      );
    }
    case 'wizz-wazz-wouzz': {
      if (playerCount < 3 || playerCount > 20) return false;
      if (
        value.awaitingAnimalForIndex !== null &&
        value.awaitingAnimalForIndex !== undefined &&
        !isIndexInRange(value.awaitingAnimalForIndex, playerCount)
      ) {
        return false;
      }
      if (value.lastPenaltyEvent !== null && value.lastPenaltyEvent !== undefined) {
        if (
          !isPlainStateRecord(value.lastPenaltyEvent) ||
          !isIndexInRange(value.lastPenaltyEvent.playerIndex, playerCount) ||
          !isValidWizzPenalty(value.lastPenaltyEvent.penalty)
        ) {
          return false;
        }
      }
      if (
        !Array.isArray(value.history) ||
        !value.history.every(
          (entry) =>
            isPlainStateRecord(entry) &&
            isNonNegativeFinite(entry.turnNumber) &&
            isIndexInRange(entry.actorIndex, playerCount) &&
            typeof entry.action === 'string' &&
            (entry.penalty === undefined || isValidWizzPenalty(entry.penalty)),
        )
      ) {
        return false;
      }
      return (
        isNonNegativeFinite(value.roundNumber) &&
        isNonNegativeFinite(value.turnCount) &&
        isIndexInRange(value.currentPlayerIndex, playerCount) &&
        (value.direction === 'cw' || value.direction === 'ccw') &&
        Array.isArray(value.citedAnimals) &&
        value.citedAnimals.every((item) => typeof item === 'string') &&
        isValidStatsArray(value.playerStats, playerCount, ['faults', 'sips', 'culSec'])
      );
    }
  }
}

export interface LocalGameFinishMeta {
  readonly finished: boolean;
  readonly difficulty: DifficultyLevel;
  readonly playerCount: number;
}

export function readLocalGameFinishMeta(
  slug: SupportedLocalGameSlug,
  storage?: KeyValueStorage,
): LocalGameFinishMeta | null {
  const restored = readLocalGameState<Record<string, unknown>>(
    slug,
    (val): val is Record<string, unknown> => isValidLocalGameStateShape(slug, val),
    storage,
  );
  if (!restored) {
    return null;
  }
  return {
    finished: restored.phase === 'finished',
    difficulty: restored.difficulty as DifficultyLevel,
    playerCount: restored.playerCount as number,
  };
}

export function updateActiveLocalGameDifficulty(
  slug: SupportedLocalGameSlug,
  difficulty: DifficultyLevel,
  storage?: KeyValueStorage,
): void {
  const active = readActiveLocalGame(storage);
  if (!active || active.slug !== slug || active.difficulty === difficulty) {
    return;
  }
  saveActiveLocalGame({ ...active, difficulty }, storage);
}

export function usePersistedLocalGameState<T>(
  slug: SupportedLocalGameSlug,
  initialOverride: T | undefined,
  createInitial: () => T,
) {
  const [state, setState] = useState<T>(() => {
    if (initialOverride !== undefined) {
      return initialOverride;
    }
    const restored = readLocalGameState<T>(
      slug,
      (val): val is T => isValidLocalGameStateShape(slug, val),
    );
    return restored ?? createInitial();
  });

  // Skip persisting an explicit SSR/test initialOverride even under React 19 StrictMode double-effects.
  const initialOverrideRef = useRef(initialOverride);

  useEffect(() => {
    if (initialOverrideRef.current !== undefined && state === initialOverrideRef.current) {
      return;
    }
    saveLocalGameState(slug, state);
    if (
      isPlainStateRecord(state) &&
      typeof state.difficulty === 'string' &&
      isValidDifficultyForSlug(slug, state.difficulty)
    ) {
      updateActiveLocalGameDifficulty(slug, state.difficulty as DifficultyLevel);
    }
  }, [slug, state]);

  return [state, setState] as const;
}
