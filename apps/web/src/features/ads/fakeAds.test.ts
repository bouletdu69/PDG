import { existsSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { CATALOG_RECIPES } from '@cdi/shared/catalog';
import { createSafeStorage } from '../../lib/storage.js';
import { BarDrawer } from '../bar/BarDrawer.js';
import { FakeAdPopup } from './FakeAdPopup.js';
import { FAKE_AD_CALM_MS, FAKE_AD_INTERVAL_MS, isFakeAdDue } from './fakeAdTiming.js';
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

  it('labels the full-screen popup as a fake ad and offers the opt-out', () => {
    const html = renderToStaticMarkup(
      createElement(FakeAdPopup, {
        dialogRef: { current: null },
        closeRef: { current: null },
        onClose: () => {},
      }),
    );
    expect(html).toContain('Fausse pub');
    expect(html).not.toMatch(/\d+ cl\b/);
    expect(html).toContain('Fermer la pub');
    expect(html).toContain('Ne plus voir de fausses pubs');
  });

  it('waits for 5 minutes and a calm table', () => {
    const now = 10 * FAKE_AD_INTERVAL_MS;
    const due = {
      now,
      lastAdAt: now - FAKE_AD_INTERVAL_MS,
      lastTouchAt: now - FAKE_AD_CALM_MS,
      isTouching: false,
    };
    expect(isFakeAdDue(due)).toBe(true);
    expect(isFakeAdDue({ ...due, lastAdAt: now - FAKE_AD_INTERVAL_MS + 1 })).toBe(false);
    expect(isFakeAdDue({ ...due, lastTouchAt: now - 1_000 })).toBe(false);
    expect(isFakeAdDue({ ...due, isTouching: true })).toBe(false);
  });

  it('ships a local poster for every cocktail and lists them all in Le Bar', () => {
    const html = renderToStaticMarkup(
      createElement(BarDrawer, { recipes: CATALOG_RECIPES, onReturnHome: () => {} }),
    );
    for (const recipe of CATALOG_RECIPES) {
      expect(existsSync(path.join(process.cwd(), 'public', recipe.poster!))).toBe(true);
      expect(html).toContain(recipe.poster!);
      expect(html).toContain(recipe.name.replaceAll("'", '&#x27;'));
      for (const { name, doseCl, dose } of recipe.ingredients) {
        expect(html).toContain(name);
        if (doseCl !== undefined) expect(html).toContain(` ${doseCl} cl`);
        if (dose !== undefined) expect(html).toContain(` ${dose}`);
      }
    }
  });
});
