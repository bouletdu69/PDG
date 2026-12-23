import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CATALOG_GAMES } from '@cdi/shared/catalog';
import {
  challengeDuelsTarget,
  createChiffouState,
  createDuelsState,
  createFinitoState,
  createKinitoState,
  createWizzState,
  playWizz,
  recordWizzAnimal,
  rollChiffouDice,
  rollDuelsTurn,
  rollFinitoTurn,
  rollKinitoCup,
} from '@cdi/shared/games';
import { enqueueFinishedSession, readOfflineQueue } from '../../lib/offline-queue.js';
import { createSafeStorage, type KeyValueStorage } from '../../lib/storage.js';
import { readTelemetryBuffer } from '../../lib/telemetry.js';
import { GameDetailView } from '../catalog/GameDetailView.js';
import { ChiffouDoigtsView } from './ChiffouDoigtsView.js';
import { DuelsView } from './DuelsView.js';
import { FinitoView } from './FinitoView.js';
import { KinitoView } from './KinitoView.js';
import { LocalGameCta } from './LocalGameCta.js';
import {
  processLocalGameFinish,
  recordLocalGameLaunch,
  resolveExitAbandonSummary,
} from './LocalGameHost.js';
import {
  ACTIVE_LOCAL_GAME_KEY,
  clearActiveLocalGame,
  clearLocalGameState,
  getLocalGameStateKey,
  isValidLocalGameStateShape,
  readActiveLocalGame,
  readLocalGameFinishMeta,
  readLocalGameState,
  updateActiveLocalGameDifficulty,
  saveActiveLocalGame,
  saveLocalGameState,
} from './localGamePersistence.js';
import {
  getSupportedLocalGameSlugs,
  isSupportedLocalGameSlug,
  LOCAL_GAME_CTA_LABEL,
} from './localGameRegistry.js';
import { PrechoView } from './PrechoView.js';
import { createWakeLockController } from './useWakeLock.js';
import { WizzWazzWouzzView } from './WizzWazzWouzzView.js';

function createMemoryKeyValue(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function createMemoryStorage() {
  return createSafeStorage({ local: createMemoryKeyValue(), session: null });
}

function createThrowingStorage(): KeyValueStorage {
  return {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };
}

describe('local game registry (all 6 E03 slugs)', () => {
  it('registers all 6 local game slugs and excludes Le 99 and prototype keys', () => {
    expect(getSupportedLocalGameSlugs()).toEqual([
      'kinito',
      'precho',
      'finito',
      'jeu-des-duels',
      'chiffou-doigts',
      'wizz-wazz-wouzz',
    ]);
    for (const slug of [
      'kinito',
      'precho',
      'finito',
      'jeu-des-duels',
      'chiffou-doigts',
      'wizz-wazz-wouzz',
    ]) {
      expect(isSupportedLocalGameSlug(slug)).toBe(true);
    }
    expect(isSupportedLocalGameSlug('le-99')).toBe(false);
    expect(isSupportedLocalGameSlug('toString')).toBe(false);
  });

  it('uses canonical CTA label « Lancer sur 1 tel »', () => {
    const html = renderToStaticMarkup(createElement(LocalGameCta, { onLaunch: () => {} }));
    expect(html).toContain(LOCAL_GAME_CTA_LABEL);
    expect(html).toContain('min-h-[52px]');
  });

  it('keeps Le 99 room code CTA intact and supports renderCta on Jeu des duels', () => {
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
        renderCta: () => createElement(LocalGameCta, { onLaunch: () => {} }),
      }),
    );
    expect(duelsHtml).toContain(LOCAL_GAME_CTA_LABEL);
    expect(duelsHtml).not.toContain('prochaine étape (E03)');
  });
});

describe('E03-REQ-09 local game launch telemetry (OKR-1)', () => {
  it('buffers game_launch with mode jouable_local for all 6 slugs', () => {
    const storage = createMemoryStorage();
    const fixedNow = new Date('2026-12-22T01:00:00.000Z');

    for (const slug of getSupportedLocalGameSlugs()) {
      const game = CATALOG_GAMES.find((g) => g.slug === slug)!;
      recordLocalGameLaunch(game, storage, fixedNow);
    }

    const buffer = readTelemetryBuffer(storage);
    expect(buffer).toHaveLength(6);
    expect(buffer.slice(0, 3)).toEqual([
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
    for (const entry of buffer) {
      expect(entry.event).toBe('game_launch');
      if (entry.event === 'game_launch') {
        expect(entry.mode).toBe('jouable_local');
        expect(entry.gameSlug).toBeTruthy();
        expect(['table_de_jeu', 'scene_canape']).toContain(entry.zone);
      }
    }
  });
});

describe('SSR smoke & ST-5 Kinito privacy (E03-REQ-02..06)', () => {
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

  it('renders FinitoView and shows deciding duel scores after a tie-breaker duel', () => {
    const seq = (...values: number[]) => {
      let i = 0;
      return () => values[i++] ?? 0;
    };
    let s = createFinitoState({ playerCount: 2, difficulty: 'souka' });
    s = rollFinitoTurn(s, seq(0.7, 0.0));
    s = rollFinitoTurn(s, seq(0.7, 0.0));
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

  it('renders DuelsView with souka/india/nico controls, triple-null loser & pot, and locked difficulty mid-duel', () => {
    const nicoHtml = renderToStaticMarkup(
      createElement(DuelsView, {
        initialDifficulty: 'nico',
        onRequestExit: () => {},
      }),
    );
    expect(nicoHtml).toContain('Souka');
    expect(nicoHtml).toContain('India (×2)');
    expect(nicoHtml).toContain('Nico (3 nuls)');
    expect(nicoHtml).toContain('Jets nuls consécutifs : 0 / 3');
    expect(nicoHtml).toContain('bg-surface-felt');
    expect(nicoHtml).toContain('Lancer 2 dés (Joueur 1)');

    // Triple null cul sec banner displays loser label and pot sips charged (in challenging phase)
    let c = 0;
    const seqNull = () => (c++ % 2 === 0 ? 0.01 : 0.2);
    let triple = createDuelsState({ difficulty: 'nico', playerCount: 3 });
    triple = rollDuelsTurn(triple, () => 0.9); // pair of 6 -> potSips > 0
    expect(triple.phase).toBe('choosing_target');
    expect(triple.potSips).toBe(12);
    triple = challengeDuelsTarget(triple, 1);
    triple = { ...triple, consecutiveNullRolls: 2 };
    triple = rollDuelsTurn(triple, seqNull); // 3rd consecutive null in challenging phase
    expect(triple.lastOutcome?.kind).toBe('triple_null_cul_sec');
    expect(triple.lastOutcome?.sips).toBe(12);
    const tripleHtml = renderToStaticMarkup(
      createElement(DuelsView, {
        initialDifficulty: 'nico',
        initialState: triple,
        onRequestExit: () => {},
      }),
    );
    expect(tripleHtml).toContain('Joueur 2 — ');
    expect(tripleHtml).toContain('cul sec immédiat');
    expect(tripleHtml).toContain('(+12 gorgées)');

    // Difficulty buttons locked during active duel
    const midDuel = rollDuelsTurn(
      createDuelsState({ difficulty: 'india', playerCount: 3 }),
      () => 0.9, // pair of 6
    );
    const midDuelHtml = renderToStaticMarkup(
      createElement(DuelsView, {
        initialDifficulty: 'india',
        initialState: midDuel,
        onRequestExit: () => {},
      }),
    );
    expect((midDuelHtml.match(/disabled=""/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it('renders ChiffouDoigtsView with only the dice: none, 1 or 2', () => {
    const render = (state: ReturnType<typeof createChiffouState>) =>
      renderToStaticMarkup(
        createElement(ChiffouDoigtsView, {
          initialDifficulty: state.difficulty,
          initialState: state,
          onRequestExit: () => {},
        }),
      );
    const souka = render(createChiffouState('souka'));
    expect(souka).not.toContain('Lancer');
    expect(souka).toContain('2 joueurs restants : chacun met 2 doigts en jeu !');
    expect(render(createChiffouState('india'))).toContain('Lancer le dé');
    const nico = render(rollChiffouDice(createChiffouState('nico'), () => 0.5));
    expect(nico).toContain('Lancer les 2 dés');
    expect(nico).toContain('distribue 8 gorgée');
    // Retour de la bande : le téléphone ne suit plus qui joue.
    expect(nico).not.toContain('Joueur 1');
  });

  it('renders WizzWazzWouzzView as an animal tracker with a duplicate warning', () => {
    const turn1Html = renderToStaticMarkup(
      createElement(WizzWazzWouzzView, {
        initialDifficulty: 'india',
        onRequestExit: () => {},
      }),
    );
    expect(turn1Html).toContain('Guide oral hors-ligne');
    expect(turn1Html).toContain('1er tour : Wazz et Wouzz sont interdits.');
    expect(turn1Html).toContain('Animaux cités (0)');
    // Retour de la bande : le téléphone ne suit plus qui joue, seulement les animaux.
    expect(turn1Html).not.toContain('Joueur 1');

    // After turn 1 with duplicate animal warning
    let after = playWizz(createWizzState({ difficulty: 'india', playerCount: 4 }));
    after = recordWizzAnimal(after, 'Renard');
    after = recordWizzAnimal(after, 'renard');
    const afterHtml = renderToStaticMarkup(
      createElement(WizzWazzWouzzView, {
        initialDifficulty: 'india',
        initialState: after,
        onRequestExit: () => {},
      }),
    );
    expect(afterHtml).toContain('déjà cité');
    expect(afterHtml).not.toContain('disabled=""');
  });
});

describe('sessionStorage persistence (E03-REQ-07)', () => {
  it('saves, restores and clears active local game and serialized state', () => {
    const session = createMemoryKeyValue();
    saveActiveLocalGame(
      { slug: 'kinito', difficulty: 'unique', startedAtMs: 1_700_000_000_000 },
      session,
    );
    expect(readActiveLocalGame(session)).toEqual({
      slug: 'kinito',
      difficulty: 'unique',
      startedAtMs: 1_700_000_000_000,
    });

    const kinitoRoll = rollKinitoCup(
      createKinitoState({ playerCount: 4, difficulty: 'unique' }),
      () => 0.9,
    );
    saveLocalGameState('kinito', kinitoRoll, session);
    const restored = readLocalGameState(
      'kinito',
      (val): val is typeof kinitoRoll => isValidLocalGameStateShape('kinito', val),
      session,
    );
    expect(restored).toEqual(kinitoRoll);

    // Restoring KinitoView with persisted secret_roll keeps dice masked (ST-5)
    const html = renderToStaticMarkup(
      createElement(KinitoView, {
        initialDifficulty: 'unique',
        initialState: restored!,
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain('Maintenir pour voir le gobelet');
    expect(html).toContain('Gobelet fermé');
    expect(html).not.toContain('Paire de 6');
    expect(html).not.toContain('Dé face 6');
    expect(html).not.toContain('Annoncer 66');
    expect(html).not.toContain('Score suffisant');

    clearActiveLocalGame(session);
    clearLocalGameState('kinito', session);
    expect(readActiveLocalGame(session)).toBeNull();
    expect(session.getItem(getLocalGameStateKey('kinito'))).toBeNull();
  });

  it('purges corrupted JSON and absorbs throwing storage without crashing', () => {
    const session = createMemoryKeyValue();
    session.setItem(ACTIVE_LOCAL_GAME_KEY, '{bad-json');
    expect(readActiveLocalGame(session)).toBeNull();
    expect(session.getItem(ACTIVE_LOCAL_GAME_KEY)).toBeNull();

    session.setItem(getLocalGameStateKey('jeu-des-duels'), JSON.stringify({ phase: 'rolling' }));
    expect(
      readLocalGameState(
        'jeu-des-duels',
        (val): val is Record<string, unknown> => isValidLocalGameStateShape('jeu-des-duels', val),
        session,
      ),
    ).toBeNull();
    expect(session.getItem(getLocalGameStateKey('jeu-des-duels'))).toBeNull();

    const broken = createThrowingStorage();
    expect(() =>
      saveActiveLocalGame({ slug: 'finito', difficulty: 'india', startedAtMs: 123 }, broken),
    ).not.toThrow();
    expect(readActiveLocalGame(broken)).toBeNull();
    expect(() => clearActiveLocalGame(broken)).not.toThrow();
    expect(() => saveLocalGameState('finito', { test: true }, broken)).not.toThrow();
    expect(
      readLocalGameState(
        'finito',
        (val): val is Record<string, unknown> => isValidLocalGameStateShape('finito', val),
        broken,
      ),
    ).toBeNull();
    expect(() => clearLocalGameState('finito', broken)).not.toThrow();
  });

  it('rejects tampered difficulty, phase, out-of-range dice and invalid playerStats in sessionStorage', () => {
    expect(
      isValidLocalGameStateShape('wizz-wazz-wouzz', {
        difficulty: 'unique',
        playerCount: 4,
        phase: 'playing',
        roundNumber: 1,
        turnCount: 0,
        currentPlayerIndex: 0,
        direction: 'cw',
        citedAnimals: [],
        playerStats: Array.from({ length: 4 }, () => ({ faults: 0, sips: 0, culSec: 0 })),
      }),
    ).toBe(false);

    const chiffou = { difficulty: 'india', playerCount: 3, phase: 'playing', rollCount: 1 };
    expect(
      isValidLocalGameStateShape('chiffou-doigts', { ...chiffou, roll: { dice: [4], total: 4 } }),
    ).toBe(true);
    expect(
      isValidLocalGameStateShape('chiffou-doigts', { ...chiffou, roll: { dice: [11], total: 11 } }),
    ).toBe(false);
    // Une partie sauvegardée par l'ancienne version est ignorée.
    expect(
      isValidLocalGameStateShape('chiffou-doigts', {
        ...chiffou,
        rollCount: undefined,
        roundNumber: 1,
      }),
    ).toBe(false);

    expect(
      isValidLocalGameStateShape('kinito', {
        difficulty: 'unique',
        playerCount: 3,
        phase: 'bogus_phase',
        roundNumber: 1,
        announcerIndex: 0,
        receiverIndex: 1,
        playerStats: Array.from({ length: 3 }, () => ({ sips: 0, culSec: 0 })),
      }),
    ).toBe(false);

    // Nested shapes that views/engines dereference on restore
    expect(
      isValidLocalGameStateShape('finito', {
        difficulty: 'india',
        playerCount: 3,
        phase: 'duel',
        roundNumber: 1,
        turnQueue: [0, 1, 2],
        activeQueuePosition: 0,
        roundRolls: {},
        duelRolls: {},
        duelParticipants: 'invalid',
        kinitoEvents: [],
        playerStats: Array.from({ length: 3 }, () => ({ sips: 0, culSec: 0, kinitosRolled: 0 })),
      }),
    ).toBe(false);

    expect(
      isValidLocalGameStateShape('wizz-wazz-wouzz', {
        difficulty: 'india',
        playerCount: 4,
        phase: 'playing',
        roundNumber: 1,
        turnCount: 1,
        currentPlayerIndex: 0,
        direction: 'cw',
        citedAnimals: [],
        lastPenaltyEvent: { playerIndex: 0, faultKind: 'animal', penalty: null },
        history: [],
        playerStats: Array.from({ length: 4 }, () => ({ faults: 0, sips: 0, culSec: 0 })),
      }),
    ).toBe(false);

    expect(
      isValidLocalGameStateShape('kinito', {
        difficulty: 'unique',
        playerCount: 3,
        phase: 'secret_roll',
        roundNumber: 1,
        announcerIndex: 0,
        receiverIndex: 1,
        previousAnnouncement: 99,
        currentRoll: { die1: 6, die2: 6 }, // missing score
        playerStats: Array.from({ length: 3 }, () => ({ sips: 0, culSec: 0 })),
      }),
    ).toBe(false);

    // updateActiveLocalGameDifficulty syncs only when active slug matches
    const syncStorage = createMemoryKeyValue();
    updateActiveLocalGameDifficulty('jeu-des-duels', 'nico', syncStorage);
    expect(readActiveLocalGame(syncStorage)).toBeNull();
    saveActiveLocalGame(
      { slug: 'jeu-des-duels', difficulty: 'india', startedAtMs: 1_700_000_000_000 },
      syncStorage,
    );
    updateActiveLocalGameDifficulty('finito', 'nico', syncStorage);
    expect(readActiveLocalGame(syncStorage)?.difficulty).toBe('india');
    updateActiveLocalGameDifficulty('jeu-des-duels', 'nico', syncStorage);
    expect(readActiveLocalGame(syncStorage)?.difficulty).toBe('nico');

    // Real meta reader returns real difficulty/playerCount and suppresses abandonnee on finished state
    const session = createMemoryKeyValue();
    const unfinished = createDuelsState({ difficulty: 'nico', playerCount: 5 });
    saveLocalGameState('jeu-des-duels', unfinished, session);
    expect(readLocalGameFinishMeta('jeu-des-duels', session)).toEqual({
      finished: false,
      difficulty: 'nico',
      playerCount: 5,
    });
    expect(resolveExitAbandonSummary('jeu-des-duels', 'india', 2, session)).toEqual({
      difficulty: 'nico',
      status: 'abandonnee',
      outcome: 'abandonnee',
      playerCount: 5,
    });

    const finished = { ...unfinished, phase: 'finished' as const };
    saveLocalGameState('jeu-des-duels', finished, session);
    expect(resolveExitAbandonSummary('jeu-des-duels', 'india', 2, session)).toBeNull();
  });
});

describe('WakeLock controller (E03-REQ-07)', () => {
  it('acquires screen wake lock, re-acquires on visibilitychange, and releases on stop', async () => {
    const release = vi.fn(async () => {});
    const request = vi.fn(async () => ({ released: false, release }));
    const listeners = new Map<string, () => void>();
    const doc = {
      visibilityState: 'visible',
      addEventListener: (_type: 'visibilitychange', listener: () => void) => {
        listeners.set('visibilitychange', listener);
      },
      removeEventListener: () => {
        listeners.delete('visibilitychange');
      },
    };

    const controller = createWakeLockController({ wakeLock: { request }, doc });
    await controller.start();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith('screen');
    expect(controller.isActive()).toBe(true);

    // Simulate tab returning to visible: old sentinel MUST be released before acquiring the new one
    await controller.handleVisibilityChange();
    expect(release).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledTimes(2);

    await controller.stop();
    expect(release).toHaveBeenCalledTimes(2);
    expect(controller.isActive()).toBe(false);
    expect(listeners.size).toBe(0);
  });

  it('absorbs missing API or rejected wakeLock requests silently and releases late sentinel after stop', async () => {
    const noApi = createWakeLockController({ wakeLock: null, doc: null });
    await expect(noApi.start()).resolves.toBeUndefined();
    expect(noApi.isActive()).toBe(false);

    const rejected = createWakeLockController({
      wakeLock: {
        request: async () => {
          throw new Error('NotAllowedError');
        },
      },
      doc: null,
    });
    await expect(rejected.start()).resolves.toBeUndefined();
    expect(rejected.isActive()).toBe(false);

    let resolveLate!: (s: { released: boolean; release: () => Promise<void> }) => void;
    const lateRelease = vi.fn(async () => {});
    const late = createWakeLockController({
      wakeLock: {
        request: () =>
          new Promise((resolve) => {
            resolveLate = resolve;
          }),
      },
      doc: null,
    });
    const startPromise = late.start();
    await late.stop();
    resolveLate({ released: false, release: lateRelease });
    await startPromise;
    expect(lateRelease).toHaveBeenCalledTimes(1);
    expect(late.isActive()).toBe(false);

    // Concurrent acquire while releasing previous sentinel must not leak intermediate sentinel
    let resolvePrevRelease!: () => void;
    const prevRelease = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolvePrevRelease = resolve;
        }),
    );
    const secondRelease = vi.fn(async () => {});
    const thirdRelease = vi.fn(async () => {});
    const sentinels = [
      { released: false, release: prevRelease },
      { released: false, release: secondRelease },
      { released: false, release: thirdRelease },
    ];
    let callIdx = 0;
    const concurrentDoc = {
      visibilityState: 'visible',
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const concurrent = createWakeLockController({
      wakeLock: {
        request: async () => sentinels[callIdx++]!,
      },
      doc: concurrentDoc,
    });
    await concurrent.start(); // acquires sentinels[0]
    const vis1 = concurrent.handleVisibilityChange(); // starts releasing sentinels[0]
    const vis2 = concurrent.handleVisibilityChange(); // acquires sentinels[1]
    resolvePrevRelease();
    await Promise.all([vis1, vis2]);
    // vis1 must have aborted after generation bump instead of acquiring sentinels[2]
    expect(callIdx).toBe(2);
    expect(concurrent.isActive()).toBe(true);
    await concurrent.stop();
    expect(secondRelease).toHaveBeenCalledTimes(1);
    expect(thirdRelease).toHaveBeenCalledTimes(0);
  });
});

describe('E03-REQ-10 local_game_finish & E02 optional archiving', () => {
  it('emits local_game_finish for guests without calling archive', () => {
    const storage = createMemoryStorage();
    const onArchiveSession = vi.fn();
    const now = new Date('2026-12-22T02:00:00.000Z');

    const result = processLocalGameFinish({
      summary: {
        gameSlug: 'jeu-des-duels',
        difficulty: 'india',
        status: 'terminee',
        outcome: '3 manches',
        playerCount: 4,
        duration_s: 240,
      },
      clientSessionId: 'local:jeu-des-duels:guest-1',
      isAuthenticated: false,
      onArchiveSession,
      storage,
      now,
    });

    expect(result.emittedTelemetry).toBe(true);
    expect(result.archivedAttempted).toBe(false);
    expect(onArchiveSession).not.toHaveBeenCalled();
    expect(readTelemetryBuffer(storage)).toEqual([
      {
        event: 'local_game_finish',
        timestamp: '2026-12-22T02:00:00.000Z',
        gameSlug: 'jeu-des-duels',
        difficulty: 'india',
        duration_s: 240,
      },
    ]);
  });

  it('archives terminee for authenticated players (including offline queue) and never archives abandonnee', () => {
    const storage = createMemoryStorage();
    const offlineStorage = createMemoryStorage();
    const onArchiveSession = vi.fn((session) => {
      enqueueFinishedSession(session, offlineStorage);
    });
    const now = new Date('2026-12-22T02:05:00.000Z');

    const finished = processLocalGameFinish({
      summary: {
        gameSlug: 'wizz-wazz-wouzz',
        difficulty: 'nico',
        status: 'terminee',
        outcome: '2 manches',
        playerCount: 5,
        duration_s: 180,
      },
      clientSessionId: 'local:wizz-wazz-wouzz:auth-1',
      isAuthenticated: true,
      onArchiveSession,
      storage,
      now,
    });

    expect(finished.archivedAttempted).toBe(true);
    expect(onArchiveSession).toHaveBeenCalledTimes(1);
    expect(readOfflineQueue(offlineStorage)).toHaveLength(1);
    expect(readOfflineQueue(offlineStorage)[0]).toMatchObject({
      kind: 'session_finish',
      session: {
        clientSessionId: 'local:wizz-wazz-wouzz:auth-1',
        gameSlug: 'wizz-wazz-wouzz',
        mode: 'jouable_local',
        difficulty: 'nico',
        status: 'terminee',
      },
    });

    // Abandonnee: emits telemetry, NEVER archives
    const abandoned = processLocalGameFinish({
      summary: {
        gameSlug: 'chiffou-doigts',
        difficulty: 'souka',
        status: 'abandonnee',
        outcome: 'abandonnee',
        playerCount: 3,
        duration_s: 45,
      },
      clientSessionId: 'local:chiffou-doigts:auth-2',
      isAuthenticated: true,
      onArchiveSession,
      storage,
      now,
    });

    expect(abandoned.emittedTelemetry).toBe(true);
    expect(abandoned.archivedAttempted).toBe(false);
    expect(onArchiveSession).toHaveBeenCalledTimes(1);
    expect(readOfflineQueue(offlineStorage)).toHaveLength(1);
    expect(readTelemetryBuffer(storage)).toHaveLength(2);
  });
});
