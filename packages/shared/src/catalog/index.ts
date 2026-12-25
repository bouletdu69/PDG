import { CATALOG_GAMES } from './games.js';
import type { CatalogCounts, GameEntry } from './types.js';

export type {
  CatalogCounts,
  CatalogFilter,
  DifficultyLevel,
  GameEntry,
  GameMode,
  GameVariant,
  GameZone,
  RecipeEntry,
} from './types.js';

export { CATALOG_GAMES } from './games.js';
export { CATALOG_RECIPES } from './recipes.js';

export {
  filterCatalogGames,
  getDefaultVariantLevel,
  getGameModeBadge,
  getGameZoneLabel,
  getVariantLabel,
  getVariantShortLabel,
  isValidJoinCode,
  matchesCatalogFilter,
  normalizeJoinCodeInput,
  normalizeSearchText,
  type CatalogFilterResult,
} from './search.js';

export function getCatalogCounts(games: readonly GameEntry[] = CATALOG_GAMES): CatalogCounts {
  const totalCount = games.length;
  const playableCount = games.reduce((count, game) => (game.playable ? count + 1 : count), 0);
  return { totalCount, playableCount };
}
