export type GameZone = 'table' | 'canape';

export type DifficultyLevel = 'souka' | 'india' | 'nico';

export type GameMode = 'multi_qr' | 'local_phone' | 'rules_only';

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
  readonly minPlayers: number;
  readonly maxPlayers: number;
  readonly variants: readonly GameVariant[];
  readonly publicSafe: boolean;
}

export interface RecipeEntry {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly intensity: DifficultyLevel;
  readonly ingredients: readonly string[];
  readonly instructions: string;
  readonly publicSafe: boolean;
}

export interface CatalogCounts {
  readonly totalCount: number;
  readonly playableCount: number;
}
