import type { RecipeEntry } from './types.js';

/**
 * Cocktails maison du Bar (`OQ-1`), repris des affiches de la bande.
 * Doses et intensité absentes des affiches : ne pas les inventer.
 */
export const CATALOG_RECIPES: readonly RecipeEntry[] = [
  createRecipe('tgv', 'TGV', ['Tequila', 'Gin', 'Vodka']),
  createRecipe('le-perroquet-sauvage', 'Le perroquet sauvage', ['Ricard', 'Get', 'Eau']),
  createRecipe('la-batterie', 'La batterie', ['Rhum', 'Bière']),
  createRecipe('jacqueline', 'Jacqueline', ['Grenadine', 'Vin blanc', 'Limonade']),
  createRecipe('la-mule', 'La mule', ['Whisky', 'Bière']),
  createRecipe('blue-moon', 'Blue moon', ['Ricard', 'Gin', 'Menthe', 'Eau']),
  createRecipe('la-prairie', 'La prairie', ['Bière', 'Menthe']),
];

function createRecipe(slug: string, name: string, ingredients: readonly string[]): RecipeEntry {
  return {
    id: slug,
    slug,
    name,
    ingredients,
    poster: `/images/cocktails/${slug}.webp`,
    publicSafe: true,
  };
}
