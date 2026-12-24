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
  createRecipe('flash-ma-queen', 'Flash Ma Queen', ['Vodka', 'Tequila', 'Grenadine', 'Schweppes']),
  createRecipe('le-mokai', 'Le Mokai', ['Vodka', 'Grenadine', 'Citron']),
  createRecipe('le-colins', "Le Colin's", ['Yeager', 'Cassis', 'Eau']),
  createRecipe('tropicocerf', 'Tropicocerf', ['Yeager', 'Oasis']),
  createRecipe('le-harvest', 'Le Harvest', ['Rhum', 'Coca', 'Grenadine', 'Citron']),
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
