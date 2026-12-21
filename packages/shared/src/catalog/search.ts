import type { CatalogFilter, DifficultyLevel, GameEntry, GameMode, GameZone } from './types.js';

/**
 * Normalise une chaîne pour la recherche instantanée (`ST-2`) :
 * - retire les accents
 * - passe en minuscules
 * - remplace tirets, apostrophes et ponctuation par des espaces
 * - réduit les espaces multiples et trim()
 * Une saisie composée uniquement d'espaces ou de ponctuation renvoie `""`.
 */
export function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function getDefaultVariantLevel(game: GameEntry): DifficultyLevel {
  const hasIndia = game.variants.some((variant) => variant.level === 'india');
  if (hasIndia) {
    return 'india';
  }
  const first = game.variants[0];
  return first ? first.level : 'unique';
}

export function getVariantLabel(level: DifficultyLevel): string {
  switch (level) {
    case 'souka':
      return 'Souka (Facile)';
    case 'india':
      return 'India (Normal)';
    case 'nico':
      return 'Nico (Hard)';
    case 'unique':
      return 'Règle unique';
  }
}

export function getVariantShortLabel(level: DifficultyLevel): string {
  switch (level) {
    case 'souka':
      return 'Souka';
    case 'india':
      return 'India';
    case 'nico':
      return 'Nico';
    case 'unique':
      return 'Règle unique';
  }
}

export function getGameModeBadge(mode: GameMode): string {
  switch (mode) {
    case 'jouable_multi':
      return 'Multi QR';
    case 'jouable_local':
      return '1 tel';
    case 'regles':
      return 'Règles';
  }
}

export function getGameZoneLabel(zone: GameZone): string {
  return zone === 'table_de_jeu' ? 'Table de jeu' : 'Coin canapé';
}

export function matchesCatalogFilter(game: GameEntry, filter: CatalogFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'playable':
      return game.playable;
    case 'table_de_jeu':
    case 'scene_canape':
      return game.zone === filter;
  }
}

export interface CatalogFilterResult {
  readonly items: readonly GameEntry[];
  readonly totalMatchesCount: number;
  readonly normalizedQuery: string;
}

function buildSearchHaystack(game: GameEntry): string {
  return normalizeSearchText(
    [
      game.name,
      game.slug,
      game.shortDescription,
      game.material,
      getGameZoneLabel(game.zone),
      getGameModeBadge(game.mode),
    ].join(' '),
  );
}

export function filterCatalogGames(
  games: readonly GameEntry[],
  rawQuery: string,
  filter: CatalogFilter,
): CatalogFilterResult {
  const normalizedQuery = normalizeSearchText(rawQuery);
  const tokens = normalizedQuery.length > 0 ? normalizedQuery.split(' ') : [];

  const matchingAll =
    tokens.length === 0
      ? games
      : games.filter((game) => {
          const haystack = buildSearchHaystack(game);
          return tokens.every((token) => haystack.includes(token));
        });

  const items = matchingAll.filter((game) => matchesCatalogFilter(game, filter));

  return {
    items,
    totalMatchesCount: matchingAll.length,
    normalizedQuery,
  };
}

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const JOIN_CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4,6}$/;

export function normalizeJoinCodeInput(raw: string): string {
  return raw
    .toUpperCase()
    .split('')
    .filter((char) => JOIN_CODE_ALPHABET.includes(char))
    .join('')
    .slice(0, 6);
}

export function isValidJoinCode(raw: string): boolean {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return JOIN_CODE_RE.test(cleaned);
}
