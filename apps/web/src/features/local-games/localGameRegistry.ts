import type { SupportedLocalGameSlug } from '@cdi/shared/games';

export interface LocalGameRegistryEntry {
  readonly slug: SupportedLocalGameSlug;
  readonly label: string;
}

/**
 * Registre complet des 7 entrées (6 jeux locaux) jouables en 1 tel (`E03`).
 */
export const LOCAL_GAME_REGISTRY: Readonly<Record<SupportedLocalGameSlug, LocalGameRegistryEntry>> = {
  kinito: { slug: 'kinito', label: 'Kinito' },
  precho: { slug: 'precho', label: 'Précho' },
  finito: { slug: 'finito', label: 'Finito' },
  'jeu-des-duels': { slug: 'jeu-des-duels', label: 'Jeu des duels' },
  'chiffou-doigts': { slug: 'chiffou-doigts', label: 'Chiffou-doigts' },
  'chifoudoigt-v2': { slug: 'chifoudoigt-v2', label: 'Chifoudoigt v2' },
  'wizz-wazz-wouzz': { slug: 'wizz-wazz-wouzz', label: 'Wizz Wazz Wouzz' },
};

export function isSupportedLocalGameSlug(slug: string): slug is SupportedLocalGameSlug {
  return Object.prototype.hasOwnProperty.call(LOCAL_GAME_REGISTRY, slug);
}

export function getSupportedLocalGameSlugs(): readonly SupportedLocalGameSlug[] {
  return Object.keys(LOCAL_GAME_REGISTRY) as SupportedLocalGameSlug[];
}

export const LOCAL_GAME_CTA_LABEL = 'Lancer sur 1 tel';
