import type { RecipeEntry, RecipeIngredient } from './types.js';

type IngredientInput = readonly [name: string, dose?: number | string];

const MOJITO_BASE: readonly IngredientInput[] = [
  ['Rhum blanc', 5],
  ['Menthe', '4 à 6 feuilles'],
  ['Citron vert', '½ pressé'],
  ['Sucre de canne', '1 c. à soupe'],
];

/**
 * Cocktails maison du Bar (`OQ-1`), repris des affiches de la bande.
 * Doses en cl données par la bande, affichées au Bar mais pas dans les fausses pubs.
 * Un ingrédient sans dose complète le verre : ne pas inventer de quantité.
 */
export const CATALOG_RECIPES: readonly RecipeEntry[] = [
  createRecipe('tgv', 'TGV', [['Tequila', 2], ['Gin', 2], ['Vodka', 2]]),
  createRecipe('le-perroquet-sauvage', 'Le perroquet sauvage', [['Ricard', 3], ['Get', 3], ['Eau']]),
  createRecipe('la-batterie', 'La batterie', [['Rhum', 5], ['Bière']]),
  createRecipe('jacqueline', 'Jacqueline', [['Grenadine', 2], ['Vin blanc', 10], ['Limonade', 15]]),
  createRecipe('la-mule', 'La mule', [['Whisky', 5], ['Bière']]),
  createRecipe('blue-moon', 'Blue moon', [['Ricard', 3], ['Gin', 3], ['Menthe', 2], ['Eau']]),
  createRecipe('la-prairie', 'La prairie', [['Menthe', 2], ['Bière']]),
  createRecipe('flash-ma-queen', 'Flash Ma Queen', [
    ['Vodka', 3],
    ['Tequila', 3],
    ['Grenadine', 2],
    ['Schweppes'],
  ]),
  createRecipe('le-mokai', 'Le Mokai', [['Vodka', 3], ['Grenadine', 2], ['Citron', 1]]),
  createRecipe('le-colins', "Le Colin's", [['Yeager', 5], ['Cassis', 2], ['Eau']]),
  createRecipe('tropicocerf', 'Tropicocerf', [['Yeager', 5], ['Oasis']]),
  createRecipe('le-harvest', 'Le Harvest', [['Rhum', 5], ['Grenadine', 2], ['Citron', 2], ['Coca']]),
  createRecipe('le-mojito-royal', 'Le Mojito Royal', [...MOJITO_BASE, ['Champagne']]),
  createRecipe('le-mojito-clochard', 'Le Mojito Clochard', [...MOJITO_BASE, ['Bière']]),
];

function createRecipe(
  slug: string,
  name: string,
  ingredients: readonly IngredientInput[],
): RecipeEntry {
  return {
    id: slug,
    slug,
    name,
    ingredients: ingredients.map(([ingredient, dose]): RecipeIngredient => {
      if (dose === undefined) return { name: ingredient };
      return typeof dose === 'number'
        ? { name: ingredient, doseCl: dose }
        : { name: ingredient, dose };
    }),
    poster: `/images/cocktails/${slug}.webp`,
    publicSafe: true,
  };
}
