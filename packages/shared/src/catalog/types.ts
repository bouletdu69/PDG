export type GameZone = 'table_de_jeu' | 'scene_canape';

export type DifficultyLevel = 'souka' | 'india' | 'nico' | 'unique';

export type GameMode = 'regles' | 'jouable_local' | 'jouable_multi';

export type CatalogFilter = 'all' | 'playable' | GameZone;

export interface GameVariant {
  readonly level: DifficultyLevel;
  readonly summary: string;
  readonly rules: readonly string[];
}

export interface GameEntry {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly zone: GameZone;
  readonly mode: GameMode;
  readonly playable: boolean;
  readonly shortDescription: string;
  readonly material: string;
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly variants: readonly GameVariant[];
  readonly publicSafe: boolean;
}

export interface RecipeIngredient {
  readonly name: string;
  /** Dose en centilitres ; absente quand on complète le verre (eau, bière, soda…). */
  readonly doseCl?: number;
  /** Dose qui ne se mesure pas en cl (feuilles, cuillère, demi-citron). */
  readonly dose?: string;
}

export interface RecipeEntry {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly intensity?: Exclude<DifficultyLevel, 'unique'>;
  readonly ingredients: readonly RecipeIngredient[];
  readonly instructions?: string;
  /** Affiche locale servie par la PWA, aussi utilisée par les fausses pubs. */
  readonly poster?: string;
  readonly publicSafe: boolean;
}

export interface CatalogCounts {
  readonly totalCount: number;
  readonly playableCount: number;
}
