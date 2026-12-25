import { normalizeSearchText } from './search.js';
import type { GameEntry, RecipeEntry } from './types.js';
import type { AvatarEntry } from '../profile/avatars.js';

export interface Inv7TextEntry {
  readonly id: string;
  readonly field: string;
  readonly text: string;
}

export interface Inv7Violation {
  readonly kind: 'not_public_safe' | 'blacklisted_term';
  readonly entityType: 'game' | 'recipe' | 'avatar' | 'e03_text';
  readonly entityId: string;
  readonly field: string;
  readonly message: string;
}

export interface Inv7AuditResult {
  readonly ok: boolean;
  readonly violations: readonly Inv7Violation[];
}

/**
 * Parse le contenu texte d'une liste noire locale `INV-7` (1 entrée par ligne, `#` pour commentaire).
 * Comportement fail-closed : lève une erreur explicite si le contenu est vide ou sans terme exploitable.
 */
export function parseBlacklistContent(content: string, sourceLabel = 'liste noire'): readonly string[] {
  const terms = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map((line) => normalizeSearchText(line))
    .filter((term) => term.length > 0);

  if (terms.length === 0) {
    throw new Error(
      `INV-7 fail-closed : la liste noire locale (${sourceLabel}) ne contient aucun terme exploitable.`,
    );
  }

  return Array.from(new Set(terms));
}

function containsNormalizedPhrase(haystack: string, needle: string): boolean {
  if (needle.length === 0 || haystack.length === 0) {
    return false;
  }
  const paddedHaystack = ` ${haystack} `;
  const paddedNeedle = ` ${needle} `;
  if (paddedHaystack.includes(paddedNeedle)) {
    return true;
  }
  const compactNeedle = needle.replace(/ /g, '');
  if (compactNeedle.length >= 4) {
    if (needle.includes(' ')) {
      return haystack.replace(/ /g, '').includes(compactNeedle);
    }
    return haystack.split(' ').some((token) => token.includes(compactNeedle));
  }
  return false;
}

/**
 * Audite le catalogue complet (jeux, slugs, variantes, recettes, avatars et textes `E03`) pour `PUBLIC_RELEASE=true` (`AD-8` / `INV-7`).
 * Ne doit jamais être réexporté depuis le barrel client `@cdi/shared/catalog`.
 */
export function auditCatalogForPublicRelease(
  games: readonly GameEntry[],
  recipes: readonly RecipeEntry[],
  blacklistTerms: readonly string[],
  avatars: readonly AvatarEntry[] = [],
  e03Texts: readonly Inv7TextEntry[] = [],
): Inv7AuditResult {
  const normalizedTerms = blacklistTerms
    .map((term) => normalizeSearchText(term))
    .filter((term) => term.length > 0);

  if (normalizedTerms.length === 0) {
    throw new Error(
      'INV-7 fail-closed : aucune entrée exploitable fournie dans la liste noire.',
    );
  }

  const violations: Inv7Violation[] = [];

  const checkField = (
    entityType: 'game' | 'recipe' | 'avatar' | 'e03_text',
    entityId: string,
    field: string,
    rawValue: string,
  ) => {
    const haystack = normalizeSearchText(rawValue);
    for (const term of normalizedTerms) {
      if (containsNormalizedPhrase(haystack, term)) {
        violations.push({
          kind: 'blacklisted_term',
          entityType,
          entityId,
          field,
          message: `INV-7 : terme interdit détecté dans ${entityType} "${entityId}" (champ "${field}").`,
        });
      }
    }
  };

  for (const game of games) {
    if (!game.publicSafe) {
      violations.push({
        kind: 'not_public_safe',
        entityType: 'game',
        entityId: game.id,
        field: 'publicSafe',
        message: `INV-7 : le jeu "${game.id}" est marqué publicSafe: false.`,
      });
    }

    checkField('game', game.id, 'id', game.id);
    checkField('game', game.id, 'slug', game.slug);
    checkField('game', game.id, 'name', game.name);
    checkField('game', game.id, 'shortDescription', game.shortDescription);
    checkField('game', game.id, 'material', game.material);

    game.variants.forEach((variant, variantIndex) => {
      checkField('game', game.id, `variants[${variantIndex}].summary`, variant.summary);
      variant.rules.forEach((rule, ruleIndex) => {
        checkField('game', game.id, `variants[${variantIndex}].rules[${ruleIndex}]`, rule);
      });
    });
  }

  for (const recipe of recipes) {
    if (!recipe.publicSafe) {
      violations.push({
        kind: 'not_public_safe',
        entityType: 'recipe',
        entityId: recipe.id,
        field: 'publicSafe',
        message: `INV-7 : la recette "${recipe.id}" est marquée publicSafe: false.`,
      });
    }

    checkField('recipe', recipe.id, 'id', recipe.id);
    checkField('recipe', recipe.id, 'slug', recipe.slug);
    checkField('recipe', recipe.id, 'name', recipe.name);
    checkField('recipe', recipe.id, 'instructions', recipe.instructions ?? '');
    recipe.ingredients.forEach((ingredient, idx) => {
      checkField('recipe', recipe.id, `ingredients[${idx}]`, ingredient.name);
    });
  }

  for (const avatar of avatars) {
    if (!avatar.publicSafe) {
      violations.push({
        kind: 'not_public_safe',
        entityType: 'avatar',
        entityId: avatar.id,
        field: 'publicSafe',
        message: `INV-7 : l'avatar "${avatar.id}" est marqué publicSafe: false.`,
      });
    }

    checkField('avatar', avatar.id, 'id', avatar.id);
    checkField('avatar', avatar.id, 'label', avatar.label);
  }

  for (const entry of e03Texts) {
    checkField('e03_text', entry.id, entry.field, entry.text);
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}
