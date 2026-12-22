import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app.js';
import { isDbUnavailableError } from './db.js';
import type { AuthProfilesController } from './routes.js';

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
    profileService: {
      getOrCreateProfile: async () => null,
      updateProfile: async () => null,
      deleteAccountAndData: async () => false,
    },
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
