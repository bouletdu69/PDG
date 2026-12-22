import {
  CATALOG_GAMES,
  filterCatalogGames,
  getDefaultVariantLevel,
  isValidJoinCode,
  normalizeJoinCodeInput,
  type CatalogFilter,
  type DifficultyLevel,
  type GameEntry,
} from '@cdi/shared/catalog';

export interface CatalogEmptyState {
  readonly kind: 'none' | 'filtered_bounce' | 'no_match';
  readonly displayQuery: string;
  readonly globalMatchesCount: number;
}

export function getCatalogEmptyState(
  games: readonly GameEntry[],
  rawQuery: string,
  filter: CatalogFilter,
): CatalogEmptyState {
  const result = filterCatalogGames(games, rawQuery, filter);
  if (result.items.length > 0) {
    return { kind: 'none', displayQuery: rawQuery.trim(), globalMatchesCount: result.totalMatchesCount };
  }

  const displayQuery = rawQuery.trim();
  if (filter !== 'all' && result.totalMatchesCount > 0) {
    return {
      kind: 'filtered_bounce',
      displayQuery,
      globalMatchesCount: result.totalMatchesCount,
    };
  }

  return {
    kind: 'no_match',
    displayQuery,
    globalMatchesCount: 0,
  };
}

export function resolveSelectedVariant(
  game: GameEntry,
  requestedLevel: DifficultyLevel | null,
) {
  if (requestedLevel) {
    const match = game.variants.find((variant) => variant.level === requestedLevel);
    if (match) {
      return match;
    }
  }
  const defaultLevel = getDefaultVariantLevel(game);
  return game.variants.find((variant) => variant.level === defaultLevel) ?? game.variants[0];
}

export function parseJoinCodeSubmission(raw: string):
  | { readonly ok: true; readonly code: string }
  | { readonly ok: false; readonly message: string } {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!isValidJoinCode(cleaned)) {
    return {
      ok: false,
      message: 'Entre un code salon de 4 à 6 caractères sans I, O, 0 ni 1.',
    };
  }
  return { ok: true, code: normalizeJoinCodeInput(cleaned) };
}

export function findGameById(gameId: string | null): GameEntry | null {
  if (!gameId) {
    return null;
  }
  return CATALOG_GAMES.find((game) => game.id === gameId) ?? null;
}

/**
 * Épingle en tête de liste les jeux favoris présents dans `items`,
 * dans l'ordre des favoris, sans jamais dupliquer d'entrée (`E02-REQ-07`).
 */
export function pinFavoriteGames(
  items: readonly GameEntry[],
  favoriteSlugs: readonly string[],
): readonly GameEntry[] {
  if (items.length <= 1 || favoriteSlugs.length === 0) {
    return items;
  }
  const bySlug = new Map<string, GameEntry>();
  for (const game of items) {
    bySlug.set(game.slug, game);
  }
  const pinned: GameEntry[] = [];
  const pinnedSlugs = new Set<string>();
  for (const slug of favoriteSlugs) {
    if (pinnedSlugs.has(slug)) continue;
    const match = bySlug.get(slug);
    if (match) {
      pinned.push(match);
      pinnedSlugs.add(slug);
    }
  }
  if (pinned.length === 0) {
    return items;
  }
  const rest = items.filter((game) => !pinnedSlugs.has(game.slug));
  return [...pinned, ...rest];
}
