import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { findGameById } from '../catalog/catalogViewState.js';
import { PrechoView } from '../local-games/PrechoView.js';
import { TabletopCardsView } from '../tabletop/TabletopCardsView.js';
import { createSafeStorage } from '../../lib/storage.js';
import { markPlayersAsked, PLAYERS_PROMPT_INTERVAL_MS, shouldAskPlayers } from './playersPrompt.js';
import {
  addPlayerName,
  getDefaultPlayerCount,
  getPlayerNames,
  parsePlayerNames,
  personalizeMessage,
  setPlayerNames,
} from './playerNames.js';

afterEach(() => setPlayerNames([]));

describe('noms des joueurs', () => {
  it('cleans names, refuses empties and duplicates, and stops at 16', () => {
    expect(addPlayerName([], '  Tiger   Bis ')).toEqual({ ok: true, names: ['Tiger Bis'] });
    expect(addPlayerName([], '   ').ok).toBe(false);
    expect(addPlayerName(['Souka'], 'souka').ok).toBe(false);
    expect(addPlayerName(Array.from({ length: 16 }, (_, i) => `P${i}`), 'Zed').ok).toBe(false);
  });

  it('asks who plays once per session, then again after 12 hours', () => {
    const storage = createSafeStorage({ local: null, session: null });
    const now = Date.now();
    expect(shouldAskPlayers(storage, now)).toBe(true);
    markPlayersAsked(storage, now);
    expect(shouldAskPlayers(storage, now + 60_000)).toBe(false);
    expect(shouldAskPlayers(storage, now + PLAYERS_PROMPT_INTERVAL_MS)).toBe(true);
    expect(shouldAskPlayers(storage, now - 60_000)).toBe(true);
    expect(shouldAskPlayers(null)).toBe(false);
  });

  it('survives a corrupted storage value', () => {
    expect(parsePlayerNames('{oops')).toEqual([]);
    expect(parsePlayerNames('{"a":1}')).toEqual([]);
    expect(parsePlayerNames('["Nico", 4, "  "]')).toEqual(['Nico']);
  });

  it('replaces engine labels, and leaves unknown players untouched', () => {
    const names = ['India', 'J1'];
    expect(personalizeMessage('J1 boit 1, J2 boit 3, J3 boit 2', names)).toBe(
      'India boit 1, J1 boit 3, J3 boit 2',
    );
    expect(personalizeMessage('Joueur 2 boit 4 gorgées.', names)).toBe('J1 boit 4 gorgées.');
  });

  it('uses the names and their count when a game starts', () => {
    setPlayerNames(['Souka', 'India', 'Nico', 'Tiger']);
    expect(getPlayerNames()).toHaveLength(4);
    expect(getDefaultPlayerCount(3)).toBe(4);
    const precho = renderToStaticMarkup(
      createElement(PrechoView, { initialDifficulty: 'souka', onRequestExit: () => {} }),
    );
    expect(precho).toContain('Souka');
    expect(precho).not.toContain('Joueur 1');
  });

  it('only names a duel when exactly 2 players are listed', () => {
    const render = () =>
      renderToStaticMarkup(
        createElement(TabletopCardsView, {
          game: findGameById('la-gay-guerre')!,
          slug: 'la-gay-guerre',
          initialDifficulty: 'souka',
          onRequestExit: () => {},
        }),
      );
    setPlayerNames(['Tiger', 'Zed', 'Kay']);
    expect(render()).toContain('Joueur 1');
    setPlayerNames(['Tiger', 'Zed']);
    expect(render()).toContain('Tiger');
  });
});
