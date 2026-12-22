import type { SupportedLocalGameSlug } from '@cdi/shared/games';

export interface LocalGameRegistryEntry {
  readonly slug: SupportedLocalGameSlug;
  readonly label: string;
}

/**
 * Registre des jeux locaux jouables en 1 tel.
 * `3.2` ajoutera ici `jeu-des-duels`, `chiffou-doigts`, `chifoudoigt-v2` et `wizz-wazz-wouzz`.
 */
export const LOCAL_GAME_REGISTRY: Readonly<Record<SupportedLocalGameSlug, LocalGameRegistryEntry>> = {
  kinito: { slug: 'kinito', label: 'Kinito' },
  precho: { slug: 'precho', label: 'Précho' },
  finito: { slug: 'finito', label: 'Finito' },
};

export function isSupportedLocalGameSlug(slug: string): slug is SupportedLocalGameSlug {
  return Object.prototype.hasOwnProperty.call(LOCAL_GAME_REGISTRY, slug);
}

export function getSupportedLocalGameSlugs(): readonly SupportedLocalGameSlug[] {
  return Object.keys(LOCAL_GAME_REGISTRY) as SupportedLocalGameSlug[];
}

export const LOCAL_GAME_CTA_LABEL = 'Lancer sur 1 tel';
