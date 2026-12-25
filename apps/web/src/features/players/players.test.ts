import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { findGameById } from '../catalog/catalogViewState.js';
import { PrechoView } from '../local-games/PrechoView.js';
import { TabletopCardsView } from '../tabletop/TabletopCardsView.js';
import { createSafeStorage } from '../../lib/storage.js';
import { purgeAccountLocalCache } from '../profile/profileCache.js';
import { formatPlayTime, parseProfileStats } from '../profile/statsFormat.js';
import { getMyResult } from './myResult.js';
import { markPlayersAsked, PLAYERS_PROMPT_INTERVAL_MS, shouldAskPlayers } from './playersPrompt.js';
import {
  addPlayerName,
  getDefaultPlayerCount,
  getMyName,
  getMyPlayerIndex,
  getPlayerNames,
  includeMyName,
  leaveMyName,
  parsePlayerNames,
  personalizeMessage,
  setMyName,
  setPlayerNames,
} from './playerNames.js';

afterEach(() => {
  setPlayerNames([]);
  setMyName(null);
});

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

  it('adds the account owner once, and forgets them when the account leaves', () => {
    setPlayerNames(['Zed', 'tiger']);
    includeMyName('Tiger');
    expect(getMyName()).toBe('tiger');
    expect(getPlayerNames()).toHaveLength(2);
    setMyName('Zed');
    includeMyName('Tiger');
    expect(getMyPlayerIndex()).toBe(0);
    setMyName(null);
    setPlayerNames(['Zed']);
    includeMyName('Un pseudo très long');
    expect(getPlayerNames()).toEqual(['Zed', 'Un pseudo tr']);
    expect(getMyPlayerIndex()).toBe(1);
    leaveMyName();
    setPlayerNames(['Zed']);
    includeMyName('Tiger');
    expect(getPlayerNames()).toEqual(['Zed']);
    purgeAccountLocalCache();
    includeMyName('Tiger');
    expect(getMyPlayerIndex()).toBe(1);
    purgeAccountLocalCache();
    expect(getMyPlayerIndex()).toBe(-1);
  });

  it('only keeps the owner result, and only when the game has a ranking', () => {
    expect(getMyResult([0, 2], 3, 2)).toBe('won');
    expect(getMyResult([0], 3, 2)).toBe('lost');
    expect(getMyResult(undefined, 3, 0)).toBeUndefined();
    expect(getMyResult([0], 3, -1)).toBeUndefined();
    expect(getMyResult([0], 2, 2)).toBeUndefined();
  });

  it('reads and formats the stats of the profile', () => {
    const stats = { games: 2, wins: 1, losses: 1, durationS: 60, byGame: [] };
    expect(parseProfileStats(stats)).toEqual(stats);
    expect(parseProfileStats({ ...stats, wins: 'x' })).toBeNull();
    expect(parseProfileStats(null)).toBeNull();
    expect([59 * 60, 60 * 60, 125 * 60].map(formatPlayTime)).toEqual(['59 min', '1 h', '2 h 05']);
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
