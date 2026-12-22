import { describe, expect, it } from 'vitest';
import { favoriteGameSlugSchema, favoritesResponseSchema } from './profile.js';
import {
  archivedGameSessionSchema,
  gameSessionInputSchema,
  mapDbToMode,
  mapModeToDb,
  sessionHistoryResponseSchema,
  sessionRecordResponseSchema,
} from './session.js';
import { isValidClientSessionId } from './session-client.js';

describe('session contract (E02-REQ-08, INV-7)', () => {
  const validSession = {
    clientSessionId: 'local-le-99-001',
    gameSlug: 'le-99',
    mode: 'jouable_multi' as const,
    difficulty: 'india' as const,
    status: 'terminee' as const,
    outcome: 'terminee',
    duration_s: 420,
    playerCount: 4,
    playedAt: '2026-12-22T01:00:00.000Z',
  };

  it('accepts valid terminee and abandonnee payloads and rejects unknown slugs or extra PII fields', () => {
    expect(gameSessionInputSchema.safeParse(validSession).success).toBe(true);
    expect(
      gameSessionInputSchema.safeParse({
        ...validSession,
        status: 'abandonnee',
        outcome: 'abandonnee',
      }).success,
    ).toBe(true);

    expect(
      gameSessionInputSchema.safeParse({
        ...validSession,
        gameSlug: 'jeu-inexistant',
      }).success,
    ).toBe(false);

    expect(
      gameSessionInputSchema.safeParse({
        ...validSession,
        email: 'user@example.com',
      }).success,
    ).toBe(false);

    expect(
      gameSessionInputSchema.safeParse({
        ...validSession,
        status: 'en_cours',
      }).success,
    ).toBe(false);

    expect(
      gameSessionInputSchema.safeParse({
        ...validSession,
        duration_s: -5,
      }).success,
    ).toBe(false);

    expect(
      gameSessionInputSchema.safeParse({
        ...validSession,
        status: 'terminee',
        outcome: 'abandonnee',
      }).success,
    ).toBe(false);
  });

  it('validates response envelopes and DB mode mapping', () => {
    expect(mapModeToDb('jouable_local')).toBe('local');
    expect(mapModeToDb('jouable_multi')).toBe('multi');
    expect(mapDbToMode('local')).toBe('jouable_local');
    expect(mapDbToMode('multi')).toBe('jouable_multi');

    const archived = {
      id: '11111111-1111-4111-8111-111111111111',
      clientSessionId: validSession.clientSessionId,
      gameSlug: 'le-99',
      mode: 'jouable_multi',
      difficulty: 'india',
      outcome: 'terminee',
      duration_s: 420,
      playerCount: 4,
      playedAt: '2026-12-22T01:00:00.000Z',
    };

    expect(archivedGameSessionSchema.safeParse(archived).success).toBe(true);
    expect(sessionRecordResponseSchema.safeParse({ archived: true, session: archived }).success).toBe(true);
    expect(
      sessionRecordResponseSchema.safeParse({ archived: false, reason: 'SESSION_IGNORED' }).success,
    ).toBe(true);
    expect(sessionHistoryResponseSchema.safeParse({ sessions: [archived] }).success).toBe(true);
    expect(isValidClientSessionId('local-abc_1:2')).toBe(true);
    expect(isValidClientSessionId('bad id with spaces')).toBe(false);
  });
});

describe('favorites schema (E02-REQ-07)', () => {
  it('accepts valid catalog slugs and rejects unknown slugs', () => {
    expect(favoriteGameSlugSchema.safeParse('le-99').success).toBe(true);
    expect(favoriteGameSlugSchema.safeParse('kinito').success).toBe(true);
    expect(favoriteGameSlugSchema.safeParse('inconnu-42').success).toBe(false);
    expect(favoritesResponseSchema.safeParse({ favorites: ['le-99', 'kinito'] }).success).toBe(true);
    expect(favoritesResponseSchema.safeParse({ favorites: ['inconnu-42'] }).success).toBe(false);
  });
});
