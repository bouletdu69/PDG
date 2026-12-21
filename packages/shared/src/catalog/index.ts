import type { CatalogCounts, GameEntry, RecipeEntry } from './types.js';

export type {
  CatalogCounts,
  DifficultyLevel,
  GameEntry,
  GameMode,
  GameVariant,
  GameZone,
  RecipeEntry,
} from './types.js';

/**
 * Catalogue initial volontairement vide avant l'import des 30 jeux Discord en S2.
 * Aucun jeu fictif n'est inventé ici.
 */
export const CATALOG_GAMES: readonly GameEntry[] = [];

/**
 * Ardoise Le Bar initialement vide avant import des recettes maison en S2.
 */
export const CATALOG_RECIPES: readonly RecipeEntry[] = [];

export function getCatalogCounts(games: readonly GameEntry[] = CATALOG_GAMES): CatalogCounts {
  const totalCount = games.length;
  const playableCount = games.reduce((count, game) => (game.playable ? count + 1 : count), 0);
  return { totalCount, playableCount };
}
