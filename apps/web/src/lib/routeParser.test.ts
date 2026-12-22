import { describe, expect, it } from 'vitest';
import { formatAppRoute, normalizeRoomCode, parseAppRoute } from './routeParser.js';

describe('routeParser', () => {
  it('parses root path as home', () => {
    expect(parseAppRoute('/')).toEqual({ kind: 'home' });
    expect(formatAppRoute({ kind: 'home' })).toBe('/');
  });

  it('parses and normalizes /room/:code', () => {
    expect(parseAppRoute('/room/abcd')).toEqual({ kind: 'room', roomCode: 'ABCD' });
    expect(parseAppRoute('/room/ab12/')).toEqual({ kind: 'room', roomCode: 'AB12' });
    expect(formatAppRoute({ kind: 'room', roomCode: 'ABCD' })).toBe('/room/ABCD');
  });

  it('rejects invalid room codes back to home', () => {
    expect(normalizeRoomCode('!!')).toBeNull();
    expect(parseAppRoute('/room/!!')).toEqual({ kind: 'home' });
    expect(parseAppRoute('/unknown')).toEqual({ kind: 'home' });
  });
});
