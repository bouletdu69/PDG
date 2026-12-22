import { describe, expect, it } from 'vitest';
import { CATALOG_GAMES } from '@cdi/shared/catalog';
import {
  findGameById,
  getCatalogEmptyState,
  parseJoinCodeSubmission,
  pinFavoriteGames,
  resolveSelectedVariant,
} from './catalogViewState.js';

describe('catalogViewState helpers', () => {
  it('detects ST-2 filtered bounce vs no_match cleanly', () => {
    expect(getCatalogEmptyState(CATALOG_GAMES, 'precho', 'scene_canape')).toEqual({
      kind: 'filtered_bounce',
      displayQuery: 'precho',
      globalMatchesCount: 1,
    });

    expect(getCatalogEmptyState(CATALOG_GAMES, 'prechot', 'scene_canape')).toEqual({
      kind: 'no_match',
      displayQuery: 'prechot',
      globalMatchesCount: 0,
    });

    expect(getCatalogEmptyState(CATALOG_GAMES, '   ', 'all')).toEqual({
      kind: 'none',
      displayQuery: '',
      globalMatchesCount: 29,
    });
  });

  it('resolves souka as default variant when present, otherwise first available', () => {
    const precho = findGameById('precho')!;
    const chifouV2 = findGameById('chifoudoigt-v2')!;
    const cultureG = findGameById('jeu-de-la-culture-g')!;
    const kinito = findGameById('kinito')!;

    expect(resolveSelectedVariant(precho, null)?.level).toBe('souka');
    expect(resolveSelectedVariant(chifouV2, null)?.level).toBe('india');
    expect(resolveSelectedVariant(precho, 'nico')?.level).toBe('nico');
    expect(resolveSelectedVariant(cultureG, 'india')?.level).toBe('souka');
    expect(resolveSelectedVariant(kinito, null)?.level).toBe('unique');
  });

  it('validates and normalizes Le 99 room join code submissions with unambiguous alphabet', () => {
    expect(parseJoinCodeSubmission('ab23')).toEqual({ ok: true, code: 'AB23' });
    expect(parseJoinCodeSubmission('k9-p7x')).toEqual({ ok: true, code: 'K9P7X' });
    expect(parseJoinCodeSubmission('IO01')).toEqual({
      ok: false,
      message: 'Entre un code salon de 4 à 6 caractères sans I, O, 0 ni 1.',
    });
    expect(parseJoinCodeSubmission('12')).toEqual({
      ok: false,
      message: 'Entre un code salon de 4 à 6 caractères sans I, O, 0 ni 1.',
    });
  });

  it('pins matching favorites at the top without duplicates (E02-REQ-07)', () => {
    const pinned = pinFavoriteGames(CATALOG_GAMES, ['le-99', 'kinito', 'le-99', 'inconnu']);
    expect(pinned.slice(0, 2).map((g) => g.slug)).toEqual(['le-99', 'kinito']);
    expect(pinned).toHaveLength(CATALOG_GAMES.length);
    const slugs = pinned.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(CATALOG_GAMES.length);

    const subset = CATALOG_GAMES.filter((g) => g.zone === 'scene_canape');
    const pinnedSubset = pinFavoriteGames(subset, ['le-99']);
    expect(pinnedSubset).toEqual(subset);
  });
});
