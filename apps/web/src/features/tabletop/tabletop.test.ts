import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CATALOG_GAMES } from '@cdi/shared/catalog';
import {
  announceQuintuplo,
  createCardTabletopState,
  callQuintuploLiar,
  createDiceTableState,
  createDrunkPyramidState,
  createGreenLineState,
  createRatoState,
  createStandard52Deck,
  DICE_TABLE_SLUGS,
  formatTabletopCardLabel,
  rollDiceTable,
  type DiceTableState,
} from '@cdi/shared/games';
import type { KeyValueStorage } from '../../lib/storage.js';
import { GameDetailView } from '../catalog/GameDetailView.js';
import { PlayingCardView } from './PlayingCardView.js';
import { TabletopCardsView } from './TabletopCardsView.js';
import { DiceTableView } from './DiceTableView.js';
import { DrunkPyramidView } from './DrunkPyramidView.js';
import { GreenLineView } from './GreenLineView.js';
import { RatoView } from './RatoView.js';
import { TabletopGameCta } from './TabletopGameCta.js';
import {
  ACTIVE_TABLETOP_GAME_KEY,
  clearActiveTabletopGame,
  clearTabletopGameState,
  getTabletopGameStateKey,
  readActiveTabletopGame,
  readTabletopGameState,
  isValidDiceTableState,
  isValidDrunkPyramidState,
  isValidGreenLineState,
  isValidRatoState,
  isValidCardTabletopState,
  saveActiveTabletopGame,
  saveTabletopGameState,
} from './tabletopPersistence.js';

const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

function createMemoryStorage(): KeyValueStorage {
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

function getGame(slug: string) {
  const game = CATALOG_GAMES.find((g) => g.slug === slug);
  if (!game) throw new Error(`Jeu introuvable : ${slug}`);
  return game;
}

describe('PlayingCardView', () => {
  it('renders a generic card back without "99" text', () => {
    const html = renderToStaticMarkup(createElement(PlayingCardView, { faceDown: true }));
    expect(html).not.toContain('99');
    expect(html).toContain('Carte face cachée');
  });

  it('renders red hearts with high-contrast #A31927 and head tags', () => {
    const kingHeart = createStandard52Deck().find((c) => c.suit === 'hearts' && c.rank === 'R')!;
    const html = renderToStaticMarkup(createElement(PlayingCardView, { card: kingHeart }));
    expect(html).toContain('text-[#A31927]');
    expect(html).toContain('TÊTE');
    expect(html).not.toMatch(EMOJI_PATTERN);
  });
});

describe('TabletopGameCta in GameDetailView', () => {
  it('renders dice, cards and tarot CTAs properly', () => {
    const q = getGame('le-quintuplo');
    const qHtml = renderToStaticMarkup(
      createElement(GameDetailView, {
        game: q,
        totalCount: 30,
        onBack: () => {},
        onNavigateRoom: () => {},
        renderCta: () => createElement(TabletopGameCta, { slug: 'le-quintuplo', onLaunch: () => {} }),
      }),
    );
    expect(qHtml).toContain('Jouer avec les dés');

    const fleure = getGame('la-fleure');
    const fHtml = renderToStaticMarkup(
      createElement(GameDetailView, {
        game: fleure,
        totalCount: 30,
        onBack: () => {},
        onNavigateRoom: () => {},
        renderCta: () => createElement(TabletopGameCta, { slug: 'la-fleure', onLaunch: () => {} }),
      }),
    );
    expect(fHtml).toContain('Jouer avec les cartes');

    const rato = getGame('le-rato');
    const rHtml = renderToStaticMarkup(
      createElement(GameDetailView, {
        game: rato,
        totalCount: 30,
        onBack: () => {},
        onNavigateRoom: () => {},
        renderCta: () => createElement(TabletopGameCta, { slug: 'le-rato', onLaunch: () => {} }),
      }),
    );
    expect(rHtml).toContain('Jouer avec le tarot');
  });
});

describe('DiceTableView SSR smoke', () => {
  const render = (state: DiceTableState) =>
    renderToStaticMarkup(
      createElement(DiceTableView, {
        game: getGame(state.slug),
        slug: state.slug,
        initialDifficulty: state.difficulty,
        initialState: state,
        onRequestExit: () => {},
      }),
    );

  it.each(DICE_TABLE_SLUGS)('renders %s with a turn, a score list and no emoji', (slug) => {
    const html = render(createDiceTableState(slug, 'india', 3));
    expect(html).toContain(slug === 'jeu-des-des' ? 'Tout le monde lance' : 'À Joueur 1 de lancer');
    expect(html).toContain('Gorgées de la partie');
    expect(html).not.toMatch(EMOJI_PATTERN);
  });

  it('never shows the quintuplo dice before the reveal', () => {
    const rolled = rollDiceTable(createDiceTableState('le-quintuplo', 'souka', 2), () => 0.99);
    expect(render(rolled)).not.toContain('Quinte de 6');
    const claimed = announceQuintuplo(rolled, { rank: 1, face: 6 }, 1);
    expect(render(claimed)).toContain('Menteur !');
    expect(render(claimed)).not.toContain('Quinte de 6');
    expect(render(callQuintuploLiar(claimed))).toContain('Quinte de 6');
  });
});

describe('TabletopCardsView SSR smoke', () => {
  it.each([
    'la-fleure',
    'traversee-du-desert',
    'jeu-des-chevaux',
    'le-dealeur',
    'dutch',
  ] as const)('renders %s cleanly without emojis or "99" card back', (slug) => {
    const html = renderToStaticMarkup(
      createElement(TabletopCardsView, {
        game: getGame(slug),
        slug,
        initialDifficulty: 'india',
        initialState: createCardTabletopState(slug, 'india', () => 0.2),
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain(slug === 'la-fleure' ? 'Carte 1' : 'Pioche');
    expect(html).toContain(slug === 'la-fleure' ? 'Impaire' : 'Défausse');
    expect(html).not.toMatch(EMOJI_PATTERN);
  });

  it('renders the rank tracker for le-dealeur', () => {
    const dealerHtml = renderToStaticMarkup(
      createElement(TabletopCardsView, {
        game: getGame('le-dealeur'),
        slug: 'le-dealeur',
        initialDifficulty: 'india',
        initialState: createCardTabletopState('le-dealeur', 'india', () => 0.2),
        onRequestExit: () => {},
      }),
    );
    expect(dealerHtml).toContain('fermeture');
    expect(dealerHtml).toContain('Essai 1 sur 2');
    expect(dealerHtml).toContain('Annoncer A, 4 restantes');
  });
});

describe('Pyramide, Ligne verte and Rato views', () => {
  it('hides every hand and unturned pyramid card', () => {
    const state = createDrunkPyramidState(3);
    const html = renderToStaticMarkup(
      createElement(DrunkPyramidView, {
        game: getGame('pyramide-de-l-ivresse'),
        initialState: state,
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain('Passe le téléphone à Joueur 1');
    for (const card of [...state.hands.flat(), ...state.pyramid.slice(1)]) {
      expect(html).not.toContain(formatTabletopCardLabel(card));
    }
    expect(html).not.toMatch(EMOJI_PATTERN);
    const saved: unknown = JSON.parse(JSON.stringify(state));
    expect(isValidDrunkPyramidState(saved)).toBe(true);
    expect(isValidDrunkPyramidState({ ...state, step: 'reveal' })).toBe(false);
  });

  it('starts with player 1 and one question', () => {
    const state = createGreenLineState('souka', 3);
    const html = renderToStaticMarkup(
      createElement(GreenLineView, {
        game: getGame('ligne-verte'),
        initialDifficulty: 'souka',
        initialState: state,
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain('À Joueur 1 de jouer');
    expect(html).toContain('Rouge ou noir ?');
    expect(html).not.toMatch(EMOJI_PATTERN);
    const saved: unknown = JSON.parse(JSON.stringify(state));
    expect(isValidGreenLineState(saved)).toBe(true);
    expect(isValidGreenLineState({ ...state, boards: [] })).toBe(false);
  });

  it('never shows a hand before its owner asks for it', () => {
    const state = createRatoState(3);
    const html = renderToStaticMarkup(
      createElement(RatoView, {
        game: getGame('le-rato'),
        initialState: state,
        onRequestExit: () => {},
      }),
    );
    expect(html).toContain('Passe le téléphone à Joueur 1');
    for (const card of state.hands.flat()) {
      expect(html).not.toContain(formatTabletopCardLabel(card));
    }
    expect(html).not.toMatch(EMOJI_PATTERN);
    const saved: unknown = JSON.parse(JSON.stringify(state));
    expect(isValidRatoState(saved)).toBe(true);
    expect(isValidRatoState({ ...state, trumps: [] })).toBe(false);
  });
});

describe('tabletopPersistence', () => {
  it('round-trips active record and dice/card states and clears corrupted entries', () => {
    const storage = createMemoryStorage();
    saveActiveTabletopGame(
      { slug: '421', difficulty: 'india', startedAtMs: 12345 },
      storage,
    );
    expect(readActiveTabletopGame(storage)).toEqual({
      slug: '421',
      difficulty: 'india',
      startedAtMs: 12345,
    });
    clearActiveTabletopGame(storage);
    expect(readActiveTabletopGame(storage)).toBeNull();

    // Corrupt active record
    storage.setItem(ACTIVE_TABLETOP_GAME_KEY, '{not-json');
    expect(readActiveTabletopGame(storage)).toBeNull();
    expect(storage.getItem(ACTIVE_TABLETOP_GAME_KEY)).toBeNull();

    // Rejects invalid/prototype slug
    storage.setItem(
      ACTIVE_TABLETOP_GAME_KEY,
      JSON.stringify({ slug: 'toString', difficulty: 'india', startedAtMs: 1 }),
    );
    expect(readActiveTabletopGame(storage)).toBeNull();

    // Dice state round-trip
    const diceState = rollDiceTable(createDiceTableState('le-quintuplo', 'souka', 4));
    saveTabletopGameState('le-quintuplo', diceState, storage);
    expect(
      readTabletopGameState(
        'le-quintuplo',
        (v): v is typeof diceState => isValidDiceTableState('le-quintuplo', v),
        storage,
      ),
    ).toEqual(diceState);
    clearTabletopGameState('le-quintuplo', storage);
    expect(storage.getItem(getTabletopGameStateKey('le-quintuplo'))).toBeNull();

    // Card state round-trip
    const cardState = createCardTabletopState('la-fleure', 'india', () => 0.2);
    saveTabletopGameState('la-fleure', cardState, storage);
    expect(
      readTabletopGameState(
        'la-fleure',
        (v): v is typeof cardState => isValidCardTabletopState('la-fleure', v),
        storage,
      ),
    ).toEqual(cardState);
  });
});
