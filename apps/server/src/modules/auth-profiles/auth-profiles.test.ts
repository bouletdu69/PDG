import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app.js';
import { isDbUnavailableError } from './db.js';
import type { ProfileService } from './profileService.js';
import type { AuthProfilesController } from './routes.js';
import { createAuthProfilesInternalService } from './service.js';

function createMockProfileService(overrides: Partial<ProfileService> = {}): ProfileService {
  return {
    getOrCreateProfile: async () => null,
    updateProfile: async () => null,
    deleteAccountAndData: async () => false,
    listFavorites: async () => [],
    addFavorite: async () => [],
    removeFavorite: async () => [],
    listFinishedSessions: async () => [],
    getStats: async () => ({ games: 0, wins: 0, losses: 0, durationS: 0, byGame: [] }),
    archiveFinishedSession: async (_userId, input) =>
      input.status === 'terminee'
        ? {
            archived: true,
            session: {
              id: '00000000-0000-4000-8000-000000000001',
              clientSessionId: input.clientSessionId,
              gameSlug: input.gameSlug,
              mode: input.mode,
              difficulty: input.difficulty,
              outcome: input.outcome,
              duration_s: input.duration_s ?? null,
              playerCount: input.playerCount ?? null,
              playedAt: input.playedAt,
            },
          }
        : { archived: false, reason: 'SESSION_IGNORED' },
    listFeedbackItems: async () => [],
    createFeedbackItem: async (_userId, input) => ({
      id: '00000000-0000-4000-8000-000000000010',
      kind: input.kind,
      title: input.title,
      details: input.details,
      status: 'open',
      authorPseudo: 'Sam',
      authorAvatarId: 'chat-nocturne',
      isOwn: true,
      createdAt: '2026-12-22T12:00:00.000Z',
    }),
    deleteFeedbackItem: async () => false,
    ...overrides,
  };
}

function createMockController(overrides: Partial<AuthProfilesController> = {}): AuthProfilesController {
  return {
    ensureReady: async () => true,
    isDbReachable: async () => true,
    getSessionUser: async () => null,
    handleAuthRequest: async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    getSignOutSetCookies: async () => [
      'better-auth.session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax',
    ],
    profileService: createMockProfileService(),
    googleEnabled: true,
    rateLimitMax: 50,
    ...overrides,
  };
}

describe('isDbUnavailableError', () => {
  it('detects direct, nested cause, AggregateError and message connection errors', () => {
    expect(isDbUnavailableError({ code: 'ECONNREFUSED' })).toBe(true);
    expect(isDbUnavailableError({ code: '57P01' })).toBe(true);
    expect(isDbUnavailableError({ cause: { code: 'ETIMEDOUT' } })).toBe(true);
    expect(
      isDbUnavailableError({ errors: [{ code: 'OTHER' }, { code: 'ECONNREFUSED' }] }),
    ).toBe(true);
    expect(isDbUnavailableError(new Error('Connection terminated unexpectedly'))).toBe(true);
    expect(isDbUnavailableError(new Error('unique constraint violation'))).toBe(false);
    expect(isDbUnavailableError(null)).toBe(false);
  });
});

describe('auth-profiles routes (E02-REQ-02, E02-REQ-04, E02-REQ-05, E02-REQ-06)', () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-auth-test-'));
    await fs.writeFile(
      path.join(tmpDir, 'index.html'),
      '<!doctype html><html lang="fr"><body>La Taverne</body></html>',
    );
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('keeps E01 active and degrades /api/profile and /api/auth/* to 503 DB_UNAVAILABLE when DB is down', async () => {
    const app: FastifyInstance = await buildApp({
      webDistDir: tmpDir,
      telemetryDir: path.join(tmpDir, 'telemetry'),
      logger: false,
      authProfiles: createMockController({
        ensureReady: async () => false,
        isDbReachable: async () => false,
      }),
    });
    await app.ready();

    try {
      const home = await app.inject({ method: 'GET', url: '/' });
      expect(home.statusCode).toBe(200);
      expect(home.body).toContain('La Taverne');

      const room = await app.inject({ method: 'GET', url: '/room/ABCD' });
      expect(room.statusCode).toBe(200);

      const health = await app.inject({ method: 'GET', url: '/api/health' });
      expect(health.statusCode).toBe(200);

      const telemetry = await app.inject({
        method: 'POST',
        url: '/api/telemetry',
        payload: {
          events: [{ event: 'session_start', timestamp: '2026-12-22T00:00:00.000Z' }],
        },
      });
      expect(telemetry.statusCode).toBe(202);

      for (const req of [
        { method: 'GET' as const, url: '/api/profile' },
        { method: 'PATCH' as const, url: '/api/profile', payload: { pseudo: 'Sam' } },
        { method: 'DELETE' as const, url: '/api/profile' },
        { method: 'GET' as const, url: '/api/profile/favorites' },
        { method: 'PUT' as const, url: '/api/profile/favorites/le-99' },
        { method: 'DELETE' as const, url: '/api/profile/favorites/le-99' },
        { method: 'GET' as const, url: '/api/profile/sessions' },
        {
          method: 'POST' as const,
          url: '/api/profile/sessions',
          payload: {
            clientSessionId: 's-1',
            gameSlug: 'le-99',
            mode: 'jouable_multi',
            difficulty: 'india',
            status: 'terminee',
            outcome: 'terminee',
            playedAt: '2026-12-22T00:00:00.000Z',
          },
        },
        { method: 'GET' as const, url: '/api/auth/providers' },
        { method: 'GET' as const, url: '/api/auth/get-session' },
      ]) {
        const res = await app.inject(req);
        expect(res.statusCode).toBe(503);
        expect(res.json()).toEqual({
          error: {
            code: 'DB_UNAVAILABLE',
            message: expect.any(String),
          },
        });
      }
    } finally {
      await app.close();
    }
  });

  it('normalizes mid-flight DB errors thrown by auth.handler or profileService to 503 DB_UNAVAILABLE', async () => {
    const app = await buildApp({
      webDistDir: tmpDir,
      logger: false,
      authProfiles: createMockController({
        isDbReachable: async () => false,
        handleAuthRequest: async () => {
          throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
        },
        getSessionUser: async () => {
          throw Object.assign(new Error('terminating connection'), { code: '57P01' });
        },
      }),
    });
    await app.ready();

    try {
      const authRes = await app.inject({ method: 'GET', url: '/api/auth/get-session' });
      expect(authRes.statusCode).toBe(503);
      expect(authRes.json().error.code).toBe('DB_UNAVAILABLE');

      const profileRes = await app.inject({ method: 'GET', url: '/api/profile' });
      expect(profileRes.statusCode).toBe(503);
      expect(profileRes.json().error.code).toBe('DB_UNAVAILABLE');
    } finally {
      await app.close();
    }
  });

  it('returns 401 JSON when accessing /api/profile as guest', async () => {
    const app = await buildApp({
      webDistDir: tmpDir,
      logger: false,
      authProfiles: createMockController(),
    });
    await app.ready();

    try {
      const getRes = await app.inject({ method: 'GET', url: '/api/profile' });
      expect(getRes.statusCode).toBe(401);
      expect(getRes.json().error.code).toBe('UNAUTHENTICATED');

      const patchRes = await app.inject({
        method: 'PATCH',
        url: '/api/profile',
        payload: { pseudo: 'Sam' },
      });
      expect(patchRes.statusCode).toBe(401);

      const delRes = await app.inject({ method: 'DELETE', url: '/api/profile' });
      expect(delRes.statusCode).toBe(401);
    } finally {
      await app.close();
    }
  });

  it('persists trimmed pseudo and avatar, validates Zod errors, and deletes account with cookie purge', async () => {
    let storedProfile: {
      userId: string;
      pseudo: string;
      avatarId: string;
      status: 'incomplet' | 'actif';
      email: string | null;
      updatedAt: string;
    } = {
      userId: '11111111-1111-4111-8111-111111111111',
      pseudo: 'Ancien',
      avatarId: 'chat-nocturne',
      status: 'incomplet',
      email: 'sam@example.com',
      updatedAt: '2026-12-22T00:00:00.000Z',
    };
    const callOrder: string[] = [];
    const deleteSpy = vi.fn(async () => {
      callOrder.push('deleteAccountAndData');
      return true;
    });
    const signOutCookiesSpy = vi.fn(async () => {
      callOrder.push('getSignOutSetCookies');
      return ['better-auth.session_token=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax'];
    });

    const app = await buildApp({
      webDistDir: tmpDir,
      logger: false,
      authProfiles: createMockController({
        getSessionUser: async () => ({ id: storedProfile.userId }),
        getSignOutSetCookies: signOutCookiesSpy,
        profileService: {
          getOrCreateProfile: async () => storedProfile,
          updateProfile: async (_userId, input) => {
            storedProfile = {
              ...storedProfile,
              pseudo: input.pseudo ?? storedProfile.pseudo,
              avatarId: input.avatarId ?? storedProfile.avatarId,
              status: 'incomplet',
              updatedAt: '2026-12-22T01:00:00.000Z',
            };
            return { ...storedProfile, status: 'actif' };
          },
          deleteAccountAndData: deleteSpy,
        },
      }),
    });
    await app.ready();

    try {
      const invalidPseudo = await app.inject({
        method: 'PATCH',
        url: '/api/profile',
        payload: { pseudo: 'A' },
      });
      expect(invalidPseudo.statusCode).toBe(400);
      expect(invalidPseudo.json().error.code).toBe('INVALID_PROFILE');

      const invalidAvatar = await app.inject({
        method: 'PATCH',
        url: '/api/profile',
        payload: { avatarId: 'non-existent' },
      });
      expect(invalidAvatar.statusCode).toBe(400);

      const okPatch = await app.inject({
        method: 'PATCH',
        url: '/api/profile',
        payload: { pseudo: '  Sam  ', avatarId: 'renard-bar' },
      });
      expect(okPatch.statusCode).toBe(200);
      expect(okPatch.json()).toMatchObject({
        pseudo: 'Sam',
        avatarId: 'renard-bar',
        status: 'actif',
      });

      const delRes = await app.inject({ method: 'DELETE', url: '/api/profile' });
      expect(delRes.statusCode).toBe(200);
      expect(delRes.json()).toEqual({ deleted: true });
      expect(deleteSpy).toHaveBeenCalledWith(storedProfile.userId);
      expect(callOrder).toEqual(['deleteAccountAndData', 'getSignOutSetCookies']);
      const setCookie = delRes.headers['set-cookie'];
      expect(String(setCookie)).toContain('Max-Age=0');
    } finally {
      await app.close();
    }
  });

  it('sanitizes OAuth callbackURL/errorCallbackURL, blocks same-origin //evil.test redirects, normalizes auth errors, and rate-limits /api/auth/*', async () => {
    let seenBody: Record<string, unknown> | null = null;
    let seenTransferEncoding: string | null = null;
    let mockAuthResponse: Response | null = null;

    const app = await buildApp({
      webDistDir: tmpDir,
      logger: false,
      authProfiles: createMockController({
        rateLimitMax: 5,
        handleAuthRequest: async (req) => {
          if (req.method === 'POST') {
            seenTransferEncoding = req.headers.get('transfer-encoding');
            seenBody = (await req.json()) as Record<string, unknown>;
          }
          if (mockAuthResponse) {
            return mockAuthResponse;
          }
          return new Response(null, {
            status: 302,
            headers: {
              location: 'https://accounts.google.com/o/oauth2/v2/auth?client_id=x',
            },
          });
        },
      }),
    });
    await app.ready();

    try {
      const evilRes = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/social',
        headers: {
          'transfer-encoding': 'chunked',
        },
        payload: {
          provider: 'google',
          callbackURL: 'https://evil.test/steal',
          errorCallbackURL: '//evil.test/err',
        },
      });
      expect(evilRes.statusCode).toBe(302);
      expect(evilRes.headers.location).toContain('https://accounts.google.com/');
      expect(seenTransferEncoding).toBeNull();
      expect(seenBody).toEqual({
        provider: 'google',
        callbackURL: '/',
        errorCallbackURL: '/',
      });

      mockAuthResponse = new Response(null, {
        status: 302,
        headers: { location: 'https://evil.test/redirect-after-auth' },
      });
      const validRes = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/social',
        payload: {
          provider: 'google',
          callbackURL: '/room/ABCD',
          errorCallbackURL: '/?auth_error=oauth_failed',
        },
      });
      expect(validRes.statusCode).toBe(302);
      expect(validRes.headers.location).toBe('/?auth_error=oauth_failed');
      expect(seenBody).toEqual({
        provider: 'google',
        callbackURL: '/room/ABCD',
        errorCallbackURL: '/?auth_error=oauth_failed',
      });

      mockAuthResponse = new Response(null, {
        status: 302,
        headers: { location: 'https://cdi.bouletech.com//evil.test' },
      });
      const protocolRelativeRes = await app.inject({
        method: 'GET',
        url: '/api/auth/callback/google',
        headers: {
          host: 'cdi.bouletech.com',
          'x-forwarded-proto': 'https',
        },
      });
      expect(protocolRelativeRes.statusCode).toBe(302);
      expect(protocolRelativeRes.headers.location).toBe('/');

      mockAuthResponse = new Response(
        JSON.stringify({ code: 'INVALID_CALLBACK', message: 'Bad callback' }),
        {
          status: 400,
          headers: { 'content-type': 'application/json' },
        },
      );
      const errNormalizedRes = await app.inject({
        method: 'GET',
        url: '/api/auth/callback/google',
      });
      expect(errNormalizedRes.statusCode).toBe(400);
      expect(errNormalizedRes.json()).toEqual({
        error: {
          code: 'INVALID_CALLBACK',
          message: 'Bad callback',
        },
      });

      mockAuthResponse = null;
      const fifth = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/social',
        payload: { provider: 'google' },
      });
      expect(fifth.statusCode).toBe(302);

      const limited = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/social',
        payload: { provider: 'google' },
      });
      expect(limited.statusCode).toBe(429);
      expect(limited.json().error.code).toBe('RATE_LIMIT_EXCEEDED');
    } finally {
      await app.close();
    }
  });
});

describe('favorites, sessions & internal service (E02-REQ-07, E02-REQ-08, E02-REQ-10)', () => {
  let tmpDir: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cdi-e02-22-test-'));
    await fs.writeFile(
      path.join(tmpDir, 'index.html'),
      '<!doctype html><html lang="fr"><body>La Taverne</body></html>',
    );
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('requires auth, validates catalog slugs, toggles favorites idempotently, and ignores abandonnee sessions', async () => {
    const storedFavorites = new Set<string>();
    const storedSessions = new Map<
      string,
      {
        id: string;
        clientSessionId: string;
        gameSlug: string;
        mode: 'jouable_local' | 'jouable_multi';
        difficulty: 'souka' | 'india' | 'nico' | 'unique';
        outcome: string;
        duration_s: number | null;
        playerCount: number | null;
        playedAt: string;
      }
    >();
    let authedUser: { id: string } | null = null;
    const archiveSpy = vi.fn(async (_userId: string, input: Parameters<ProfileService['archiveFinishedSession']>[1]) => {
      if (input.status !== 'terminee') {
        return { archived: false as const, reason: 'SESSION_IGNORED' as const };
      }
      if (!storedSessions.has(input.clientSessionId)) {
        storedSessions.set(input.clientSessionId, {
          id: `00000000-0000-4000-8000-00000000000${storedSessions.size + 1}`,
          clientSessionId: input.clientSessionId,
          gameSlug: input.gameSlug,
          mode: input.mode,
          difficulty: input.difficulty,
          outcome: input.outcome,
          duration_s: input.duration_s ?? null,
          playerCount: input.playerCount ?? null,
          playedAt: input.playedAt,
        });
      }
      return {
        archived: true as const,
        session: storedSessions.get(input.clientSessionId)!,
      };
    });

    const profileService = createMockProfileService({
      listFavorites: async () => Array.from(storedFavorites),
      addFavorite: async (_userId, slug) => {
        storedFavorites.add(slug);
        return Array.from(storedFavorites);
      },
      removeFavorite: async (_userId, slug) => {
        storedFavorites.delete(slug);
        return Array.from(storedFavorites);
      },
      listFinishedSessions: async () => Array.from(storedSessions.values()),
      archiveFinishedSession: archiveSpy,
    });

    const app = await buildApp({
      webDistDir: tmpDir,
      logger: false,
      authProfiles: createMockController({
        getSessionUser: async () => authedUser,
        profileService,
      }),
    });
    await app.ready();

    try {
      // Guest -> 401 on all new routes
      for (const req of [
        { method: 'GET' as const, url: '/api/profile/favorites' },
        { method: 'PUT' as const, url: '/api/profile/favorites/le-99' },
        { method: 'DELETE' as const, url: '/api/profile/favorites/le-99' },
        { method: 'GET' as const, url: '/api/profile/stats' },
        { method: 'GET' as const, url: '/api/profile/sessions' },
        { method: 'POST' as const, url: '/api/profile/sessions', payload: {} },
      ]) {
        const res = await app.inject(req);
        expect(res.statusCode).toBe(401);
        expect(res.json().error.code).toBe('UNAUTHENTICATED');
      }

      authedUser = { id: 'u-1' };

      const stats = await app.inject({ method: 'GET', url: '/api/profile/stats' });
      expect(stats.statusCode).toBe(200);
      expect(stats.json()).toEqual({ games: 0, wins: 0, losses: 0, durationS: 0, byGame: [] });

      // Only the account owner's own result is accepted
      const badResult = await app.inject({
        method: 'POST',
        url: '/api/profile/sessions',
        payload: {
          clientSessionId: 's-result',
          gameSlug: 'kinito',
          mode: 'jouable_local',
          difficulty: 'souka',
          status: 'terminee',
          outcome: 'terminee',
          result: 'draw',
          playedAt: '2026-12-22T01:00:00.000Z',
        },
      });
      expect(badResult.statusCode).toBe(400);

      // Invalid favorite slug -> 400
      const badFav = await app.inject({
        method: 'PUT',
        url: '/api/profile/favorites/not-a-game',
      });
      expect(badFav.statusCode).toBe(400);
      expect(badFav.json().error.code).toBe('INVALID_FAVORITE');

      // Idempotent add twice -> single entry
      const add1 = await app.inject({ method: 'PUT', url: '/api/profile/favorites/le-99' });
      const add2 = await app.inject({ method: 'PUT', url: '/api/profile/favorites/le-99' });
      expect(add1.statusCode).toBe(200);
      expect(add2.statusCode).toBe(200);
      expect(add2.json()).toEqual({ favorites: ['le-99'] });

      // Remove
      const del = await app.inject({ method: 'DELETE', url: '/api/profile/favorites/le-99' });
      expect(del.statusCode).toBe(200);
      expect(del.json()).toEqual({ favorites: [] });

      // Invalid session -> 400
      const badSession = await app.inject({
        method: 'POST',
        url: '/api/profile/sessions',
        payload: { gameSlug: 'le-99', status: 'terminee' },
      });
      expect(badSession.statusCode).toBe(400);
      expect(badSession.json().error.code).toBe('INVALID_SESSION');

      // Abandoned session -> ignored without invoking persistence
      const abandoned = await app.inject({
        method: 'POST',
        url: '/api/profile/sessions',
        payload: {
          clientSessionId: 's-abandoned',
          gameSlug: 'kinito',
          mode: 'jouable_local',
          difficulty: 'souka',
          status: 'abandonnee',
          outcome: 'abandonnee',
          playedAt: '2026-12-22T01:00:00.000Z',
        },
      });
      expect(abandoned.statusCode).toBe(200);
      expect(abandoned.json()).toEqual({ archived: false, reason: 'SESSION_IGNORED' });
      expect(archiveSpy).not.toHaveBeenCalled();

      // Finished session -> archived idempotently twice
      const finishedPayload = {
        clientSessionId: 's-finished-1',
        gameSlug: 'le-99',
        mode: 'jouable_multi',
        difficulty: 'nico',
        status: 'terminee',
        outcome: 'terminee',
        duration_s: 360,
        playerCount: 5,
        playedAt: '2026-12-22T01:10:00.000Z',
      };
      const fin1 = await app.inject({
        method: 'POST',
        url: '/api/profile/sessions',
        payload: finishedPayload,
      });
      const fin2 = await app.inject({
        method: 'POST',
        url: '/api/profile/sessions',
        payload: finishedPayload,
      });
      expect(fin1.statusCode).toBe(201);
      expect(fin2.statusCode).toBe(201);
      expect(fin1.json().archived).toBe(true);
      expect(storedSessions.size).toBe(1);

      const history = await app.inject({ method: 'GET', url: '/api/profile/sessions' });
      expect(history.statusCode).toBe(200);
      expect(history.json().sessions).toHaveLength(1);
      expect(history.json().sessions[0].gameSlug).toBe('le-99');
    } finally {
      await app.close();
    }
  });

  it('exposes typed internal service without email or SQL leaks and ignores abandonnee sessions', async () => {
    const archiveSpy = vi.fn(async () => ({
      archived: true as const,
      session: {
        id: '00000000-0000-4000-8000-000000000010',
        clientSessionId: 'room-1',
        gameSlug: 'le-99',
        mode: 'jouable_multi' as const,
        difficulty: 'india' as const,
        outcome: 'terminee',
        duration_s: 300,
        playerCount: 4,
        playedAt: '2026-12-22T02:00:00.000Z',
      },
    }));

    const internalService = createAuthProfilesInternalService(
      createMockProfileService({
        getOrCreateProfile: async (userId) =>
          userId === 'u-1'
            ? {
                userId: 'u-1',
                pseudo: 'Sam',
                avatarId: 'renard-bar',
                status: 'actif',
                email: 'private@example.com',
                updatedAt: '2026-12-22T02:00:00.000Z',
              }
            : null,
        archiveFinishedSession: archiveSpy,
      }),
    );

    const summary = await internalService.getConnectedProfile('u-1');
    expect(summary).toEqual({
      userId: 'u-1',
      pseudo: 'Sam',
      avatarId: 'renard-bar',
      status: 'actif',
    });
    expect('email' in (summary ?? {})).toBe(false);
    expect(await internalService.getConnectedProfile('missing')).toBeNull();

    const ignored = await internalService.archiveFinishedSession('u-1', {
      clientSessionId: 'room-abandon',
      gameSlug: 'le-99',
      mode: 'jouable_multi',
      difficulty: 'india',
      status: 'abandonnee',
      outcome: 'abandonnee',
      playedAt: '2026-12-22T02:00:00.000Z',
    });
    expect(ignored).toEqual({ archived: false, reason: 'SESSION_IGNORED' });
    expect(archiveSpy).not.toHaveBeenCalled();

    const saved = await internalService.archiveFinishedSession('u-1', {
      clientSessionId: 'room-1',
      gameSlug: 'le-99',
      mode: 'jouable_multi',
      difficulty: 'india',
      status: 'terminee',
      outcome: 'terminee',
      duration_s: 300,
      playerCount: 4,
      playedAt: '2026-12-22T02:00:00.000Z',
    });
    expect(saved.archived).toBe(true);
    expect(archiveSpy).toHaveBeenCalledTimes(1);
  });

  it('exposes /api/feedback with 503 degradation, auth guard, validation, author-only delete and rate limit', async () => {
    const downApp: FastifyInstance = await buildApp({
      webDistDir: tmpDir,
      telemetryDir: path.join(tmpDir, 'telemetry-fb-down'),
      logger: false,
      authProfiles: createMockController({
        ensureReady: async () => false,
        isDbReachable: async () => false,
      }),
    });
    await downApp.ready();
    try {
      const getDown = await downApp.inject({ method: 'GET', url: '/api/feedback' });
      expect(getDown.statusCode).toBe(503);
      expect(getDown.json()).toMatchObject({ error: { code: 'DB_UNAVAILABLE' } });

      const postDown = await downApp.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { kind: 'idea', title: 'Test', details: 'Détails suffisants' },
      });
      expect(postDown.statusCode).toBe(503);

      const delDown = await downApp.inject({
        method: 'DELETE',
        url: '/api/feedback/550e8400-e29b-41d4-a716-446655440000',
      });
      expect(delDown.statusCode).toBe(503);
    } finally {
      await downApp.close();
    }

    const stored = new Map<string, { userId: string; kind: 'idea' | 'bug'; title: string; details: string }>();
    let currentUserId: string | null = null;
    const itemId = '550e8400-e29b-41d4-a716-446655440000';

    const app: FastifyInstance = await buildApp({
      webDistDir: tmpDir,
      telemetryDir: path.join(tmpDir, 'telemetry-fb'),
      logger: false,
      authProfiles: createMockController({
        rateLimitMax: 20,
        getSessionUser: async () => (currentUserId ? { id: currentUserId } : null),
        profileService: createMockProfileService({
          listFeedbackItems: async (viewerId) =>
            [...stored.entries()].map(([id, row]) => ({
              id,
              kind: row.kind,
              title: row.title,
              details: row.details,
              status: 'open' as const,
              authorPseudo: row.userId === 'u-1' ? 'Sam' : 'Léa',
              authorAvatarId: 'chat-nocturne',
              isOwn: row.userId === viewerId,
              createdAt: '2026-12-22T12:00:00.000Z',
            })),
          createFeedbackItem: async (userId, input) => {
            stored.set(itemId, { userId, ...input });
            return {
              id: itemId,
              kind: input.kind,
              title: input.title,
              details: input.details,
              status: 'open',
              authorPseudo: 'Sam',
              authorAvatarId: 'chat-nocturne',
              isOwn: true,
              createdAt: '2026-12-22T12:00:00.000Z',
            };
          },
          deleteFeedbackItem: async (userId, id) => {
            const existing = stored.get(id);
            if (!existing || existing.userId !== userId) return false;
            stored.delete(id);
            return true;
          },
        }),
      }),
    });
    await app.ready();

    try {
      expect((await app.inject({ method: 'GET', url: '/api/feedback' })).statusCode).toBe(401);
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/api/feedback',
            payload: { kind: 'idea', title: 'Test', details: 'Détails suffisants' },
          })
        ).statusCode,
      ).toBe(401);

      currentUserId = 'u-1';
      const invalid = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { kind: 'idea', title: 'a', details: 'x' },
      });
      expect(invalid.statusCode).toBe(400);
      expect(invalid.json()).toMatchObject({ error: { code: 'INVALID_FEEDBACK' } });

      const created = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { kind: 'bug', title: '  Score coupé  ', details: '  Sur écran 375px  ' },
      });
      expect(created.statusCode).toBe(201);
      const createdJson = created.json();
      expect(createdJson.item).toMatchObject({
        id: itemId,
        kind: 'bug',
        title: 'Score coupé',
        details: 'Sur écran 375px',
        status: 'open',
        isOwn: true,
      });
      expect('userId' in createdJson.item).toBe(false);
      expect('email' in createdJson.item).toBe(false);

      currentUserId = 'u-2';
      const listOther = await app.inject({ method: 'GET', url: '/api/feedback' });
      expect(listOther.statusCode).toBe(200);
      expect(listOther.json().items[0]).toMatchObject({ id: itemId, isOwn: false });
      expect('userId' in listOther.json().items[0]).toBe(false);

      const delInvalidId = await app.inject({ method: 'DELETE', url: '/api/feedback/bad-id' });
      expect(delInvalidId.statusCode).toBe(400);

      const delOther = await app.inject({ method: 'DELETE', url: `/api/feedback/${itemId}` });
      expect(delOther.statusCode).toBe(404);

      currentUserId = 'u-1';
      const delOwn = await app.inject({ method: 'DELETE', url: `/api/feedback/${itemId}` });
      expect(delOwn.statusCode).toBe(200);
      expect(delOwn.json()).toEqual({ deleted: true });

      // Per-user quota caps at 10 valid POSTs / 10 min (401/400 do not consume u-1 quota; 1 valid POST already sent)
      currentUserId = 'u-2';
      const u2Ok = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { kind: 'idea', title: 'Idée Léa', details: 'Détails suffisants' },
      });
      expect(u2Ok.statusCode).toBe(201);

      currentUserId = 'u-1';
      for (let i = 0; i < 9; i += 1) {
        const res = await app.inject({
          method: 'POST',
          url: '/api/feedback',
          payload: { kind: 'idea', title: `Idée ${i}`, details: 'Détails suffisants' },
        });
        expect(res.statusCode).toBe(201);
      }
      const rateLimited = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { kind: 'idea', title: 'Trop vite', details: 'Détails suffisants' },
      });
      expect(rateLimited.statusCode).toBe(429);
      expect(rateLimited.json()).toMatchObject({ error: { code: 'FEEDBACK_RATE_LIMIT' } });

      // Another user on the same Wi-Fi IP is still allowed
      currentUserId = 'u-2';
      const u2StillOk = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { kind: 'idea', title: 'Idée Léa 2', details: 'Détails suffisants' },
      });
      expect(u2StillOk.statusCode).toBe(201);
    } finally {
      await app.close();
    }
  });
});
