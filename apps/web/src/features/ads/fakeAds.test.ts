import { existsSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { CATALOG_RECIPES } from '@cdi/shared/catalog';
import { createSafeStorage } from '../../lib/storage.js';
import { BarDrawer } from '../bar/BarDrawer.js';
import { FakeAdBanner } from './FakeAdBanner.js';
import { areFakeAdsEnabled, setFakeAdsEnabled } from './fakeAdsSetting.js';

afterEach(() => setFakeAdsEnabled(true));

describe('fausses pubs de cocktails', () => {
  it('is enabled by default and remembers the opt-out', () => {
    const storage = createSafeStorage({ local: null, session: null });
    expect(areFakeAdsEnabled(storage)).toBe(true);
    setFakeAdsEnabled(false, storage);
    expect(areFakeAdsEnabled(storage)).toBe(false);
    setFakeAdsEnabled(true, storage);
    expect(areFakeAdsEnabled(storage)).toBe(true);
  });

  it('labels the banner as a fake ad', () => {
    expect(renderToStaticMarkup(createElement(FakeAdBanner))).toContain('Fausse pub');
  });

  it('ships a local poster for every cocktail and lists them all in Le Bar', () => {
    const html = renderToStaticMarkup(
      createElement(BarDrawer, { recipes: CATALOG_RECIPES, onReturnHome: () => {} }),
    );
    for (const recipe of CATALOG_RECIPES) {
      expect(existsSync(path.join(process.cwd(), 'public', recipe.poster!))).toBe(true);
      expect(html).toContain(recipe.poster!);
      expect(html).toContain(recipe.name);
    }
  });
});
