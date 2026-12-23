import { describe, expect, it } from 'vitest';
import {
  CATALOG_GAMES,
  CATALOG_RECIPES,
  filterCatalogGames,
  getCatalogCounts,
  getDefaultVariantLevel,
  getGameModeBadge,
  getVariantLabel,
  isValidJoinCode,
  normalizeJoinCodeInput,
  normalizeSearchText,
} from './index.js';

describe('catalog integrity (E01-REQ-07)', () => {
  it('contains exactly 29 real games with unique ids and slugs and the 7 house cocktails (OQ-1)', () => {
    expect(CATALOG_GAMES).toHaveLength(29);
    expect(CATALOG_RECIPES).toHaveLength(7);
    expect(new Set(CATALOG_RECIPES.map((recipe) => recipe.id)).size).toBe(7);
    for (const recipe of CATALOG_RECIPES) {
      expect(recipe.ingredients.length).toBeGreaterThanOrEqual(2);
      expect(recipe.poster).toBe(`/images/cocktails/${recipe.slug}.webp`);
    }

    const ids = new Set(CATALOG_GAMES.map((game) => game.id));
    const slugs = new Set(CATALOG_GAMES.map((game) => game.slug));
    expect(ids.size).toBe(29);
    expect(slugs.size).toBe(29);
    expect(slugs.has('le-podeck')).toBe(false);

    for (const game of CATALOG_GAMES) {
      expect(['table_de_jeu', 'scene_canape']).toContain(game.zone);
      expect(['regles', 'jouable_local', 'jouable_multi']).toContain(game.mode);
      expect(game.playable).toBe(game.mode !== 'regles');
      expect(game.variants.length).toBeGreaterThanOrEqual(1);
      expect(game.variants.length).toBeLessThanOrEqual(3);
      expect(game.minPlayers).toBeGreaterThanOrEqual(1);
      expect(game.maxPlayers).toBeGreaterThanOrEqual(game.minPlayers);
      expect(game.slug).toMatch(/^[a-z0-9-]+$/);
      expect(game.publicSafe).toBe(true);

      const variantLevels = new Set(game.variants.map((variant) => variant.level));
      expect(variantLevels.size).toBe(game.variants.length);
      if (variantLevels.has('unique')) {
        expect(game.variants).toHaveLength(1);
      }
    }
  });

  it('computes exact dynamic counts by zone and mode', () => {
    expect(getCatalogCounts()).toEqual({ totalCount: 29, playableCount: 26 });

    const tableGames = CATALOG_GAMES.filter((g) => g.zone === 'table_de_jeu');
    const canapeGames = CATALOG_GAMES.filter((g) => g.zone === 'scene_canape');
    const localGames = CATALOG_GAMES.filter((g) => g.mode === 'jouable_local');
    const multiGames = CATALOG_GAMES.filter((g) => g.mode === 'jouable_multi');
    const rulesGames = CATALOG_GAMES.filter((g) => g.mode === 'regles');

    expect(tableGames).toHaveLength(23);
    expect(canapeGames).toHaveLength(6);
    expect(localGames).toHaveLength(25);
    expect(multiGames).toHaveLength(1);
    expect(rulesGames).toHaveLength(3);
    expect(rulesGames.map((g) => g.slug).sort()).toEqual([
      'jeu-de-la-culture-g',
      'jeu-du-regard',
      'qui-veut-des-gros-nichons',
    ]);
  });

  it('places the 6 E03 flagship games (+ v2) in jouable_local with Précho at table_de_jeu', () => {
    const expectedLocalIds = [
      'kinito',
      'wizz-wazz-wouzz',
      'jeu-des-duels',
      'precho',
      'chiffou-doigts',
      'chifoudoigt-v2',
      'finito',
    ];
    for (const id of expectedLocalIds) {
      const game = CATALOG_GAMES.find((entry) => entry.id === id);
      expect(game, `Missing ${id}`).toBeDefined();
      expect(game?.mode).toBe('jouable_local');
      expect(game?.playable).toBe(true);
    }

    const precho = CATALOG_GAMES.find((entry) => entry.id === 'precho');
    expect(precho?.zone).toBe('table_de_jeu');
  });

  it('configures Le 99 as jouable_multi with canonical rules and bounds', () => {
    const le99 = CATALOG_GAMES.find((entry) => entry.id === 'le-99');
    expect(le99).toBeDefined();
    expect(le99?.mode).toBe('jouable_multi');
    expect(le99?.playable).toBe(true);
    expect(le99?.zone).toBe('table_de_jeu');
    expect(le99?.minPlayers).toBe(2);
    expect(le99?.maxPlayers).toBe(10);
    expect(le99?.shortDescription).toContain('Roi=70');
    expect(le99?.shortDescription).toContain('Dame=sens');
    expect(le99?.shortDescription).toContain('Valet=±10');
    expect(le99?.shortDescription).toContain('As=1');
  });

  it('applies OQ-2 fixes on Dutch, Le dealeur and Pyramide de l’ivresse', () => {
    const dutch = CATALOG_GAMES.find((entry) => entry.id === 'dutch');
    expect(dutch?.variants.map((v) => v.level)).toEqual(['souka', 'india', 'nico']);

    const dealeur = CATALOG_GAMES.find((entry) => entry.id === 'le-dealeur');
    const dealeurNico = dealeur?.variants.find((v) => v.level === 'nico');
    expect(dealeurNico?.rules.join(' ')).toContain('écart');

    const pyramide = CATALOG_GAMES.find((entry) => entry.id === 'pyramide-de-l-ivresse');
    expect(pyramide?.variants).toHaveLength(1);
    expect(pyramide?.variants[0]?.level).toBe('unique');
    expect(pyramide?.variants[0]?.rules.join(' ')).toContain('Bluff');
  });

  it('selects souka as default variant when present, otherwise first available', () => {
    const precho = CATALOG_GAMES.find((entry) => entry.id === 'precho')!;
    const chifouV2 = CATALOG_GAMES.find((entry) => entry.id === 'chifoudoigt-v2')!;
    const cultureG = CATALOG_GAMES.find((entry) => entry.id === 'jeu-de-la-culture-g')!;
    const kinito = CATALOG_GAMES.find((entry) => entry.id === 'kinito')!;

    expect(getDefaultVariantLevel(precho)).toBe('souka');
    expect(getDefaultVariantLevel(chifouV2)).toBe('india');
    expect(getDefaultVariantLevel(cultureG)).toBe('souka');
    expect(getDefaultVariantLevel(kinito)).toBe('unique');
    expect(getVariantLabel('unique')).toBe('Règle unique');
    expect(getGameModeBadge('jouable_multi')).toBe('Multi QR');
    expect(getGameModeBadge('jouable_local')).toBe('1 tel');
    expect(getGameModeBadge('regles')).toBe('Règles');
  });
});

describe('normalized search and ST-2 bounce (E01-REQ-08, E01-REQ-09)', () => {
  it('normalizes accents, case, hyphens, apostrophes and punctuation', () => {
    expect(normalizeSearchText('  Précho!  ')).toBe('precho');
    expect(normalizeSearchText('Chiffou-doigts')).toBe('chiffou doigts');
    expect(normalizeSearchText("L'autobus")).toBe('l autobus');
    expect(normalizeSearchText('   ')).toBe('');
    expect(normalizeSearchText('---...')).toBe('');
  });

  it('finds Précho with "precho" and Chiffou-doigts with "chiffou doigts"', () => {
    const prechoRes = filterCatalogGames(CATALOG_GAMES, 'precho', 'all');
    expect(prechoRes.items.some((game) => game.id === 'precho')).toBe(true);

    const chiffouRes = filterCatalogGames(CATALOG_GAMES, 'chiffou doigts', 'all');
    expect(chiffouRes.items.some((game) => game.id === 'chiffou-doigts')).toBe(true);
  });

  it('treats whitespace-only queries as empty', () => {
    const res = filterCatalogGames(CATALOG_GAMES, '   ', 'all');
    expect(res.normalizedQuery).toBe('');
    expect(res.items).toHaveLength(29);
    expect(res.totalMatchesCount).toBe(29);
  });

  it('reports global matches count when active filter hides ST-2 results', () => {
    const filteredOut = filterCatalogGames(CATALOG_GAMES, 'precho', 'scene_canape');
    expect(filteredOut.items).toHaveLength(0);
    expect(filteredOut.totalMatchesCount).toBe(1);

    const trulyEmpty = filterCatalogGames(CATALOG_GAMES, 'prechot', 'scene_canape');
    expect(trulyEmpty.items).toHaveLength(0);
    expect(trulyEmpty.totalMatchesCount).toBe(0);
  });

  it('normalizes and validates join codes for Le 99 using unambiguous alphabet', () => {
    expect(normalizeJoinCodeInput('ab-cd')).toBe('ABCD');
    expect(normalizeJoinCodeInput('io01k9')).toBe('K9');
    expect(isValidJoinCode('abcd')).toBe(true);
    expect(isValidJoinCode('k9px23')).toBe(true);
    expect(isValidJoinCode('IO01')).toBe(false);
    expect(isValidJoinCode('AB1D')).toBe(false);
    expect(isValidJoinCode('abc')).toBe(false);
    expect(isValidJoinCode('')).toBe(false);
  });
});
