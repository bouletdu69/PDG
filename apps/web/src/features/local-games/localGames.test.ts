import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CATALOG_GAMES } from '@cdi/shared/catalog';
import {
  createFinitoState,
  createKinitoState,
  rollFinitoTurn,
  rollKinitoCup,
} from '@cdi/shared/games';
import { createSafeStorage, type KeyValueStorage } from '../../lib/storage.js';
import { readTelemetryBuffer } from '../../lib/telemetry.js';
import { GameDetailView } from '../catalog/GameDetailView.js';
import { FinitoView } from './FinitoView.js';
import { KinitoView } from './KinitoView.js';
import { LocalGameCta } from './LocalGameCta.js';
import { recordLocalGameLaunch } from './LocalGameHost.js';
import {
  getSupportedLocalGameSlugs,
  isSupportedLocalGameSlug,
  LOCAL_GAME_CTA_LABEL,
} from './localGameRegistry.js';
import { PrechoView } from './PrechoView.js';

function createMemoryStorage() {
  const map = new Map<string, string>();
  const backing: KeyValueStorage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  return createSafeStorage({ local: backing, session: null });
}

describe('local game registry (3.1)', () => {
  it('registers kinito, precho and finito and leaves 3.2 games unregistered', () => {
    expect(getSupportedLocalGameSlugs()).toEqual(['kinito', 'precho', 'finito']);
    expect(isSupportedLocalGameSlug('kinito')).toBe(true);
    expect(isSupportedLocalGameSlug('precho')).toBe(true);
    expect(isSupportedLocalGameSlug('finito')).toBe(true);
    expect(isSupportedLocalGameSlug('jeu-des-duels')).toBe(false);
    expect(isSupportedLocalGameSlug('chiffou-doigts')).toBe(false);
    expect(isSupportedLocalGameSlug('chifoudoigt-v2')).toBe(false);
    expect(isSupportedLocalGameSlug('wizz-wazz-wouzz')).toBe(false);
    expect(isSupportedLocalGameSlug('le-99')).toBe(false);
    expect(isSupportedLocalGameSlug('toString')).toBe(false);
  });

  it('uses canonical CTA label « Lancer sur 1 tel »', () => {
    const html = renderToStaticMarkup(createElement(LocalGameCta, { onLaunch: () => {} }));
    expect(html).toContain(LOCAL_GAME_CTA_LABEL);
    expect(html).toContain('min-h-[52px]');
  });

  it('keeps Le 99 room code CTA and 3.2 local game notice intact in GameDetailView', () => {
    const le99 = CATALOG_GAMES.find((g) => g.id === 'le-99')!;
    const le99Html = renderToStaticMarkup(
      createElement(GameDetailView, {
        game: le99,
        totalCount: 30,
        onBack: () => {},
        onNavigateRoom: () => {},
      }),
    );
    expect(le99Html).toContain('Rejoindre avec un code');

    const duels = CATALOG_GAMES.find((g) => g.id === 'jeu-des-duels')!;
    const duelsHtml = renderToStaticMarkup(
      createElement(GameDetailView, {
        game: duels,
        totalCount: 30,
        onBack: () => {},
        onNavigateRoom: () => {},
      }),
    );
    expect(duelsHtml).toContain('prochaine étape (E03)');
  });
});

describe('E03-REQ-09 local game launch telemetry (OKR-1)', () => {
  it('buffers game_launch with mode jouable_local for kinito, precho and finito', () => {
    const storage = createMemoryStorage();
    const fixedNow = new Date('2026-12-22T01:00:00.000Z');

    for (const slug of ['kinito', 'precho', 'finito'] as const) {
      const game = CATALOG_GAMES.find((g) => g.slug === slug)!;
      recordLocalGameLaunch(game, storage, fixedNow);
    }

    expect(readTelemetryBuffer(storage)).toEqual([
      {
        event: 'game_launch',
        timestamp: '2026-12-22T01:00:00.000Z',
        gameSlug: 'kinito',
        zone: 'table_de_jeu',
        mode: 'jouable_local',
      },
      {
        event: 'game_launch',
        timestamp: '2026-12-22T01:00:00.000Z',
        gameSlug: 'precho',
        zone: 'table_de_jeu',
        mode: 'jouable_local',
      },
      {
        event: 'game_launch',
        timestamp: '2026-12-22T01:00:00.000Z',
        gameSlug: 'finito',
        zone: 'table_de_jeu',
        mode: 'jouable_local',
      },
    ]);
  });
});

describe('SSR smoke & ST-5 Kinito privacy (E03-REQ-02, 03, 04)', () => {
  it('renders KinitoView initially with anonymous seat label and masked dice', () => {
    const html = renderToStaticMarkup(
      createElement(KinitoView, {
        initialDifficulty: 'unique',
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain('Joueur 1');
    expect(html).toContain('Secouer le gobelet');
    expect(html).toContain('bg-surface-felt');
    expect(html).not.toContain('Bluff démasqué');
    expect(html).toContain('Dé 1 prêt à lancer');
  });

  it('keeps secret_roll dice hidden behind HoldToReveal at rest (zero ST-5 leak of rolled pair 66)', () => {
    const secretState = rollKinitoCup(
      createKinitoState({ playerCount: 3, difficulty: 'unique' }),
      () => 0.95, // 6 et 6 -> paire de 6 (66)
    );
    expect(secretState.phase).toBe('secret_roll');
    expect(secretState.currentRoll?.score).toBe(66);

    const html = renderToStaticMarkup(
      createElement(KinitoView, {
        initialDifficulty: 'unique',
        initialState: secretState,
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain('Maintenir pour voir le gobelet');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('Gobelet fermé');
    expect(html).toContain('Maintiens le gobelet pour voir tes dés');
    expect(html).toContain('text-center text-[14px] font-medium text-ink-muted');
    expect(html).toContain('disabled=""');
    expect(html).not.toContain('Paire de 6');
    expect(html).not.toContain('Dé face 6');
    expect(html).not.toContain('Score suffisant');
  });

  it('renders PrechoView on souka, india and nico with expected dice count labels', () => {
    const soukaHtml = renderToStaticMarkup(
      createElement(PrechoView, {
        initialDifficulty: 'souka',
        onRequestExit: () => {},
      }),
    );
    expect(soukaHtml).toContain('Souka · 0 dé');
    expect(soukaHtml).toContain('Lancer (0 dé)');
    expect(soukaHtml).toContain('Figure bizarre');

    const indiaHtml = renderToStaticMarkup(
      createElement(PrechoView, {
        initialDifficulty: 'india',
        onRequestExit: () => {},
      }),
    );
    expect(indiaHtml).toContain('Lancer (1 dé)');
    expect(indiaHtml).toContain('Précho');

    const nicoHtml = renderToStaticMarkup(
      createElement(PrechoView, {
        initialDifficulty: 'nico',
        onRequestExit: () => {},
      }),
    );
    expect(nicoHtml).toContain('Lancer (2 dés)');
  });

  it('renders FinitoView on souka, india and nico with anonymous players and Kinito hierarchy', () => {
    const html = renderToStaticMarkup(
      createElement(FinitoView, {
        initialDifficulty: 'nico',
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain('Souka');
    expect(html).toContain('India (+51)');
    expect(html).toContain('Nico (+Kinito)');
    expect(html).toContain('Joueur 1');
    expect(html).toContain('Hiérarchie Kinito');
    expect(html).toContain('bg-surface-felt');
  });

  it('shows deciding duel scores (not pre-duel tie) in FinitoView round_over after a tie-breaker duel', () => {
    const seq = (...values: number[]) => {
      let i = 0;
      return () => values[i++] ?? 0;
    };
    let s = createFinitoState({ playerCount: 2, difficulty: 'souka' });
    // Round 1 tie: P1 rolls 51 (0.7 -> 5, 0.0 -> 1), P2 rolls 51 -> triggers duel.
    s = rollFinitoTurn(s, seq(0.7, 0.0));
    s = rollFinitoTurn(s, seq(0.7, 0.0));
    expect(s.phase).toBe('duel');
    // Duel: P1 rolls 62 (0.9 -> 6, 0.2 -> 2), P2 rolls 32 (0.4 -> 3, 0.2 -> 2) -> P2 loses.
    s = rollFinitoTurn(s, seq(0.9, 0.2));
    s = rollFinitoTurn(s, seq(0.4, 0.2));
    expect(s.phase).toBe('round_over');

    const html = renderToStaticMarkup(
      createElement(FinitoView, {
        initialDifficulty: 'souka',
        initialState: s,
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain('Scores du duel');
    expect(html).toContain('>62');
    expect(html).toContain('>32');
    expect(html).not.toContain('Scores de la manche');
  });
});
