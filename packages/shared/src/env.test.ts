import { describe, expect, it } from 'vitest';
import { EnvValidationError, parseServerEnv } from './env.js';
import { createApiError } from './errors.js';

function createValidEnv(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    NODE_ENV: 'test',
    PORT: '3000',
    APP_URL: 'https://cdi.bouletech.com',
    BETTER_AUTH_URL: 'https://cdi.bouletech.com',
    DATABASE_URL: 'postgresql://cdi:super-secret-pass@cdi-db:5432/cdi',
    BETTER_AUTH_SECRET: 'super-secret-better-auth-key-value',
    POSTGRES_DB: 'cdi',
    POSTGRES_USER: 'cdi',
    POSTGRES_PASSWORD: 'super-secret-db-password',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    ...overrides,
  };
}

describe('parseServerEnv', () => {
  it('accepts a valid environment with optional keys omitted', () => {
    const env = parseServerEnv(createValidEnv());
    expect(env.NODE_ENV).toBe('test');
    expect(env.PORT).toBe(3000);
    expect(env.GOOGLE_CLIENT_ID).toBe('');
    expect(env.GOOGLE_CLIENT_SECRET).toBe('');
    expect(env.PUBLIC_RELEASE).toBeUndefined();
  });

  it('parses optional PUBLIC_RELEASE boolean flag', () => {
    const env = parseServerEnv(createValidEnv({ PUBLIC_RELEASE: 'true' }));
    expect(env.PUBLIC_RELEASE).toBe(true);
  });

  it('rejects invalid PORT without echoing raw secret values', () => {
    try {
      parseServerEnv(createValidEnv({ PORT: 'abc' }));
      expect.unreachable('Should have thrown EnvValidationError');
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      const err = error as EnvValidationError;
      expect(err.invalidKeys).toContain('PORT');
      expect(err.message).toContain('PORT');
      expect(err.message).not.toContain('super-secret-pass');
      expect(err.message).not.toContain('super-secret-better-auth-key-value');
      expect(err.message).not.toContain('super-secret-db-password');
    }
  });

  it('rejects out-of-range PORT and non-postgres DATABASE_URL', () => {
    const badDbSecret = 'mysql://admin:TOP_SECRET_LEAK_CHECK@host/db';
    try {
      parseServerEnv(createValidEnv({ PORT: '70000', DATABASE_URL: badDbSecret }));
      expect.unreachable('Should have thrown EnvValidationError');
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      const err = error as EnvValidationError;
      expect(err.invalidKeys).toContain('PORT');
      expect(err.invalidKeys).toContain('DATABASE_URL');
      expect(err.message).not.toContain('TOP_SECRET_LEAK_CHECK');
    }
  });

  it('rejects missing NODE_ENV', () => {
    try {
      parseServerEnv(createValidEnv({ NODE_ENV: undefined }));
      expect.unreachable('Should have thrown EnvValidationError');
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect((error as EnvValidationError).invalidKeys).toContain('NODE_ENV');
    }
  });

  it('rejects whitespace-only secrets and database identifiers', () => {
    try {
      parseServerEnv(
        createValidEnv({
          BETTER_AUTH_SECRET: '   ',
          POSTGRES_DB: '  ',
          POSTGRES_USER: '\t',
          POSTGRES_PASSWORD: '   ',
        }),
      );
      expect.unreachable('Should have thrown EnvValidationError');
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      const err = error as EnvValidationError;
      expect(err.invalidKeys).toContain('BETTER_AUTH_SECRET');
      expect(err.invalidKeys).toContain('POSTGRES_DB');
      expect(err.invalidKeys).toContain('POSTGRES_USER');
      expect(err.invalidKeys).toContain('POSTGRES_PASSWORD');
    }
  });

  it('parses optional trimmed HOST and WEB_DIST_DIR', () => {
    const env = parseServerEnv(
      createValidEnv({
        HOST: ' 127.0.0.1 ',
        WEB_DIST_DIR: ' /srv/web/dist ',
      }),
    );
    expect(env.HOST).toBe('127.0.0.1');
    expect(env.WEB_DIST_DIR).toBe('/srv/web/dist');
  });

  it('returns French validation messages for NODE_ENV, HOST, WEB_DIST_DIR and PUBLIC_RELEASE', () => {
    try {
      parseServerEnv(
        createValidEnv({
          NODE_ENV: 'staging',
          HOST: '   ',
          WEB_DIST_DIR: '  ',
          PUBLIC_RELEASE: 'yes',
        }),
      );
      expect.unreachable('Should have thrown EnvValidationError');
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      const err = error as EnvValidationError;
      expect(err.message).toContain('Doit valoir "development", "production" ou "test"');
      expect(err.message).toContain('Hôte non vide requis');
      expect(err.message).toContain('Chemin web dist non vide requis');
      expect(err.message).toContain('Doit valoir "true" ou "false"');
    }
  });
});

describe('createApiError', () => {
  it('returns canonical error envelope', () => {
    expect(createApiError('NOT_FOUND', 'Introuvable')).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Introuvable',
      },
    });
  });
});
