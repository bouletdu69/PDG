import { describe, expect, it } from 'vitest';
import { CATALOG_GAMES, CATALOG_RECIPES, getCatalogCounts, type GameEntry } from './index.js';

describe('catalog helpers', () => {
  it('starts empty before S2 import', () => {
    expect(CATALOG_GAMES).toHaveLength(0);
    expect(CATALOG_RECIPES).toHaveLength(0);
    expect(getCatalogCounts()).toEqual({ totalCount: 0, playableCount: 0 });
  });

  it('computes dynamic totalCount and playableCount', () => {
    const sample: readonly GameEntry[] = [
      {
        id: 'sample-1',
        slug: 'sample-1',
        name: 'Sample 1',
        zone: 'table',
        mode: 'local_phone',
        playable: true,
        shortDescription: 'Test',
        minPlayers: 2,
        maxPlayers: 8,
        variants: [{ level: 'india', summary: 'Std', rules: ['R1'] }],
        publicSafe: true,
      },
      {
        id: 'sample-2',
        slug: 'sample-2',
        name: 'Sample 2',
        zone: 'canape',
        mode: 'rules_only',
        playable: false,
        shortDescription: 'Test 2',
        minPlayers: 2,
        maxPlayers: 10,
        variants: [{ level: 'souka', summary: 'Easy', rules: ['R2'] }],
        publicSafe: true,
      },
    ];
    expect(getCatalogCounts(sample)).toEqual({ totalCount: 2, playableCount: 1 });
  });
});
