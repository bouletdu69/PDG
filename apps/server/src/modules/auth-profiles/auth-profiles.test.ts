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
        { method: 'GET' as const, url: '/api/profile/sessions' },
        { method: 'POST' as const, url: '/api/profile/sessions', payload: {} },
      ]) {
        const res = await app.inject(req);
        expect(res.statusCode).toBe(401);
        expect(res.json().error.code).toBe('UNAUTHENTICATED');
      }

      authedUser = { id: 'u-1' };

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
});
