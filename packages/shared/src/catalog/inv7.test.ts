import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG_GAMES, CATALOG_RECIPES, type GameEntry, type RecipeEntry } from './index.js';
import { STATIC_AVATARS, type AvatarEntry } from '../profile/avatars.js';
import { E03_TEXTS } from '../games/texts.js';
import { auditCatalogForPublicRelease, parseBlacklistContent } from './inv7-audit.js';

function loadBlacklistFailClosed(blacklistPath: string | undefined): readonly string[] {
  const trimmedPath = blacklistPath?.trim() ?? '';
  if (trimmedPath.length === 0) {
    throw new Error(
      'INV-7 fail-closed : la variable INV7_BLACKLIST_PATH est obligatoire lorsque PUBLIC_RELEASE=true.',
    );
  }

  let content: string;
  try {
    content = readFileSync(trimmedPath, 'utf8');
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'erreur de lecture';
    throw new Error(
      `INV-7 fail-closed : impossible de lire la liste noire locale (${trimmedPath}) : ${reason}`,
    );
  }

  return parseBlacklistContent(content, trimmedPath);
}

function createCleanGame(overrides: Partial<GameEntry> = {}): GameEntry {
  return {
    id: 'clean-game',
    slug: 'clean-game',
    name: 'Jeu propre',
    zone: 'table_de_jeu',
    mode: 'regles',
    playable: false,
    shortDescription: 'Description neutre.',
    material: '1 dé',
    minPlayers: 2,
    maxPlayers: 8,
    publicSafe: true,
    variants: [
      {
        level: 'unique',
        summary: 'Résumé neutre.',
        rules: ['Règle neutre.'],
      },
    ],
    ...overrides,
  };
}

function createCleanRecipe(overrides: Partial<RecipeEntry> = {}): RecipeEntry {
  return {
    id: 'clean-recipe',
    slug: 'clean-recipe',
    name: 'Cocktail neutre',
    intensity: 'india',
    ingredients: [{ name: 'Eau pétillante' }],
    instructions: 'Servir frais.',
    publicSafe: true,
    ...overrides,
  };
}

describe('INV-7 public release guardrail (E01-REQ-12, E01-REQ-12.1)', () => {
  it('enforces fail-closed blacklist loading when PUBLIC_RELEASE=true', () => {
    if (process.env.PUBLIC_RELEASE !== 'true') {
      return;
    }

    const blacklistTerms = loadBlacklistFailClosed(process.env.INV7_BLACKLIST_PATH);
    const result = auditCatalogForPublicRelease(
      CATALOG_GAMES,
      CATALOG_RECIPES,
      blacklistTerms,
      STATIC_AVATARS,
      E03_TEXTS,
    );
    expect(result.violations.map((v) => v.message)).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('negative case 1: fails closed when INV7_BLACKLIST_PATH is missing, unreadable or empty', () => {
    expect(() => loadBlacklistFailClosed(undefined)).toThrow(/INV7_BLACKLIST_PATH/);
    expect(() => loadBlacklistFailClosed('   ')).toThrow(/INV7_BLACKLIST_PATH/);
    expect(() => loadBlacklistFailClosed('/tmp/does-not-exist-inv7-blacklist.txt')).toThrow(
      /impossible de lire/,
    );
    expect(() => auditCatalogForPublicRelease([], [], [])).toThrow(/INV-7 fail-closed/);
    expect(() => auditCatalogForPublicRelease([], [], ['   ', '---'])).toThrow(/INV-7 fail-closed/);

    const dir = mkdtempSync(join(tmpdir(), 'cdi-inv7-empty-'));
    try {
      const emptyFile = join(dir, 'blacklist.txt');
      writeFileSync(emptyFile, '# seulement un commentaire\n   \n', 'utf8');
      expect(() => loadBlacklistFailClosed(emptyFile)).toThrow(/aucun terme/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('negative case 2: fails when a game or recipe is marked publicSafe: false', () => {
    const gameResult = auditCatalogForPublicRelease(
      [createCleanGame({ publicSafe: false })],
      [],
      ['jean-dupont'],
    );
    expect(gameResult.ok).toBe(false);
    expect(gameResult.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'not_public_safe',
          entityType: 'game',
          entityId: 'clean-game',
        }),
      ]),
    );

    const recipeResult = auditCatalogForPublicRelease(
      [],
      [createCleanRecipe({ publicSafe: false })],
      ['jean-dupont'],
    );
    expect(recipeResult.ok).toBe(false);
    expect(recipeResult.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'not_public_safe',
          entityType: 'recipe',
          entityId: 'clean-recipe',
        }),
      ]),
    );
  });

  it('negative case 3: fails when a blacklisted name appears in name, slug, variant or recipe', () => {
    const blacklist = ['Durand Test'];

    const slugViolation = auditCatalogForPublicRelease(
      [createCleanGame({ slug: 'jeu-durand-test' })],
      [],
      blacklist,
    );
    expect(slugViolation.ok).toBe(false);
    expect(slugViolation.violations.some((v) => v.field === 'slug')).toBe(true);

    const variantViolation = auditCatalogForPublicRelease(
      [
        createCleanGame({
          variants: [
            {
              level: 'unique',
              summary: 'Résumé',
              rules: ['Inventé par durand-test en soirée.'],
            },
          ],
        }),
      ],
      [],
      blacklist,
    );
    expect(variantViolation.ok).toBe(false);
    expect(variantViolation.violations.some((v) => v.field === 'variants[0].rules[0]')).toBe(true);

    const stuckSlugViolation = auditCatalogForPublicRelease(
      [createCleanGame({ slug: 'jeudurandtest' })],
      [],
      blacklist,
    );
    expect(stuckSlugViolation.ok).toBe(false);
    expect(stuckSlugViolation.violations.some((v) => v.field === 'slug')).toBe(true);

    const recipeViolation = auditCatalogForPublicRelease(
      [],
      [createCleanRecipe({ instructions: 'Spécialité de Dürand Test.' })],
      blacklist,
    );
    expect(recipeViolation.ok).toBe(false);
    expect(recipeViolation.violations.some((v) => v.entityType === 'recipe')).toBe(true);

    const shortGluedViolation = auditCatalogForPublicRelease(
      [createCleanGame({ slug: 'jeutoto' })],
      [],
      ['toto'],
    );
    expect(shortGluedViolation.ok).toBe(false);
    expect(shortGluedViolation.violations.some((v) => v.field === 'slug')).toBe(true);

    const crossWordSafe = auditCatalogForPublicRelease(
      [createCleanGame({ shortDescription: 'Un bon atout pour gagner.' })],
      [],
      ['onatou'],
    );
    expect(crossWordSafe.ok).toBe(true);
  });

  it('passes cleanly on the real catalog against a purely fictional blacklist file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cdi-inv7-ok-'));
    try {
      const blacklistFile = join(dir, 'blacklist.txt');
      writeFileSync(
        blacklistFile,
        ['# Termes strictement fictifs (zéro vrai nom civil en Git)', 'dupont-fictif', 'martin-exemple', 'zoe-test'].join('\n'),
        'utf8',
      );
      const terms = loadBlacklistFailClosed(blacklistFile);
      const result = auditCatalogForPublicRelease(
        CATALOG_GAMES,
        CATALOG_RECIPES,
        terms,
        STATIC_AVATARS,
        E03_TEXTS,
      );
      expect(result.violations.map((v) => v.message)).toEqual([]);
      expect(result.ok).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('negative case 4: fails when an avatar is not publicSafe or contains a blacklisted name', () => {
    const unsafeAvatar: AvatarEntry = {
      id: 'avatar-prive',
      label: 'Masque Test',
      bgHex: '#32294A',
      accentHex: '#FFB800',
      publicSafe: false,
    };
    const safeFail = auditCatalogForPublicRelease([], [], ['dupont-fictif'], [unsafeAvatar]);
    expect(safeFail.ok).toBe(false);
    expect(safeFail.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'not_public_safe',
          entityType: 'avatar',
          entityId: 'avatar-prive',
        }),
      ]),
    );

    const namedAvatar: AvatarEntry = {
      id: 'avatar-dupont-fictif',
      label: 'Le Dupont Fictif',
      bgHex: '#32294A',
      accentHex: '#FFB800',
      publicSafe: true,
    };
    const termFail = auditCatalogForPublicRelease([], [], ['dupont-fictif'], [namedAvatar]);
    expect(termFail.ok).toBe(false);
    expect(termFail.violations.some((v) => v.entityType === 'avatar' && v.field === 'id')).toBe(true);
    expect(termFail.violations.some((v) => v.entityType === 'avatar' && v.field === 'label')).toBe(
      true,
    );
  });

  it('negative case 5: fails when a blacklisted fictional name appears in E03 texts (E03-REQ-08)', () => {
    const poisonedTexts = [
      ...E03_TEXTS,
      {
        id: 'jeu-des-duels',
        field: 'testNote',
        text: 'Règle inventée par Dupont-Fictif pendant une soirée.',
      },
    ];
    const result = auditCatalogForPublicRelease([], [], ['dupont-fictif'], [], poisonedTexts);
    expect(result.ok).toBe(false);
    expect(result.violations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'blacklisted_term',
          entityType: 'e03_text',
          entityId: 'jeu-des-duels',
          field: 'testNote',
        }),
      ]),
    );
  });
});
