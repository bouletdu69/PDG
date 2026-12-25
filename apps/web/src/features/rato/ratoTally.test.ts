import type { RatoRoomView } from '@cdi/shared/games';
import { describe, expect, it } from 'vitest';
import { buildRatoSession, updateRatoTally } from './ratoTally.js';

const view = (you: string, scores: Record<string, number>) =>
  ({
    roomCode: 'ABCDE',
    turn: 4,
    you,
    players: Object.entries(scores).map(([id, given]) => ({ id, given })),
  }) as unknown as RatoRoomView;

describe('résultat du rato', () => {
  it('keeps the scores of the players who already left', () => {
    const start = updateRatoTally(null, view('b', { a: 10, b: 20, c: 50 }), 1_000);
    const afterLeave = updateRatoTally(start, view('b', { a: 10, b: 20 }), 9_000);
    const session = buildRatoSession(afterLeave, 61_000);
    expect(session).toMatchObject({ result: 'lost', playerCount: 3, duration_s: 60 });
    const winner = updateRatoTally(null, view('c', { a: 10, b: 20, c: 50 }), 1_000);
    expect(buildRatoSession(winner, 2_000)?.result).toBe('won');
  });

  it('ignores a table where nothing happened', () => {
    expect(buildRatoSession(updateRatoTally(null, view('a', { a: 0, b: 0 }), 0), 1)).toBeNull();
    expect(buildRatoSession(updateRatoTally(null, view('a', { a: 5 }), 0), 1)).toBeNull();
  });
});
