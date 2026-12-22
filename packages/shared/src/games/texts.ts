/**
 * Registre client-safe des textes UI et règles courtes utilisés par les jeux locaux `E03`.
 * Audité mécaniquement par `INV-7` (`AD-8`) lors du build `PUBLIC_RELEASE=true`.
 * Aucune dépendance à `zod`, `node:fs` ni nom civil.
 */
export interface E03TextEntry {
  readonly id: string;
  readonly field: string;
  readonly text: string;
}

export const E03_TEXTS: readonly E03TextEntry[] = [
  // Commun E03
  { id: 'host', field: 'subtitle', text: 'Mode 1 tel · Hors-ligne' },
  { id: 'host', field: 'exitTitle', text: 'Quitter la partie en cours ?' },
  { id: 'host', field: 'exitDescription', text: 'Ta manche locale sera abandonnée.' },
  { id: 'host', field: 'cta', text: 'Lancer sur 1 tel' },
  { id: 'host', field: 'finishedTitle', text: 'Partie terminée' },
  { id: 'host', field: 'replay', text: 'Rejouer' },
  { id: 'host', field: 'backToCard', text: 'Retour à la fiche' },
  // Kinito
  { id: 'kinito', field: 'readyPrompt', text: 'Secouer le gobelet' },
  { id: 'kinito', field: 'holdLabel', text: 'Maintenir pour voir le gobelet' },
  { id: 'kinito', field: 'releaseLabel', text: 'Relâche pour cacher' },
  { id: 'kinito', field: 'closedCup', text: 'Gobelet fermé · personne ne voit tes dés.' },
  // Précho
  { id: 'precho', field: 'weirdFigure', text: 'Capsules emboîtées ou dé dedans : la table tranche !' },
  // Finito
  { id: 'finito', field: 'intro', text: 'Hiérarchie Kinito : le plus bas boit cul sec.' },
  // Jeu des duels
  { id: 'jeu-des-duels', field: 'intro', text: 'Fais 7, 9, 11 ou une paire pour lancer un défi.' },
  { id: 'jeu-des-duels', field: 'drinkingRule', text: 'Interdit de défier quelqu’un qui est déjà en train de boire.' },
  { id: 'jeu-des-duels', field: 'overrideTwoPlayers', text: 'Défier malgré tout (2 joueurs)' },
  { id: 'jeu-des-duels', field: 'tripleNull', text: '3 jets nuls d’affilée : cul sec immédiat !' },
  { id: 'jeu-des-duels', field: 'soukaNote', text: 'Souka : paires croissantes, +face en gorgées.' },
  { id: 'jeu-des-duels', field: 'indiaNote', text: 'India : paires de force égale, +2×face en gorgées.' },
  { id: 'jeu-des-duels', field: 'nicoNote', text: 'Nico : comme India, 3 jets nuls d’affilée = cul sec.' },
  // Chiffou-doigts & v2
  { id: 'chiffou-doigts', field: 'intro', text: 'Annonce « chiffou X » pendant que chacun garde ou retire son doigt.' },
  { id: 'chiffou-doigts', field: 'twoFingers', text: '2 joueurs restants : chacun met 2 doigts en jeu !' },
  { id: 'chiffou-doigts', field: 'soukaNote', text: 'Souka : le dernier perdant boit 5 gorgées.' },
  { id: 'chiffou-doigts', field: 'indiaNote', text: 'India : lance 1 dé 6 faces, le perdant boit 5 × résultat.' },
  { id: 'chiffou-doigts', field: 'nicoNote', text: 'Nico : lance 1 dé 12 faces, le perdant boit 5 × résultat.' },
  { id: 'chifoudoigt-v2', field: 'intro', text: 'Lance le dé avant chaque palier pour fixer les gorgées distribuées.' },
  { id: 'chifoudoigt-v2', field: 'indiaNote', text: 'India : 1d6 relancé à chaque élimination.' },
  { id: 'chifoudoigt-v2', field: 'nicoNote', text: 'Nico : 2d6 cumulés relancés à chaque élimination.' },
  // Wizz Wazz Wouzz
  { id: 'wizz-wazz-wouzz', field: 'intro', text: 'Aide orale hors-ligne : enchaîne Wizz, Wazz et Wouzz.' },
  { id: 'wizz-wazz-wouzz', field: 'firstTurnRule', text: '1er tour : Wazz et Wouzz sont interdits.' },
  { id: 'wizz-wazz-wouzz', field: 'wizzRule', text: 'Wizz : passe au joueur suivant.' },
  { id: 'wizz-wazz-wouzz', field: 'wazzRule', text: 'Wazz : inverse le sens de jeu.' },
  { id: 'wizz-wazz-wouzz', field: 'wouzzRule', text: 'Wouzz : désigne un joueur qui cite un animal inédit.' },
  { id: 'wizz-wazz-wouzz', field: 'soukaPenalty', text: 'Souka : toute faute = 3 gorgées.' },
  { id: 'wizz-wazz-wouzz', field: 'indiaPenalty', text: 'India : animal 5g · Wazz/lent 8g · Wizz 10g.' },
  { id: 'wizz-wazz-wouzz', field: 'nicoPenalty', text: 'Nico : toute faute = cul sec immédiat.' },
];

export function getE03Text(id: string, field: string): string {
  return E03_TEXTS.find((entry) => entry.id === id && entry.field === field)?.text ?? '';
}
