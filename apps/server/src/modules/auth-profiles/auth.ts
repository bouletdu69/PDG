import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import type { AuthDb } from './db.js';
import { accounts, sessions, users, verifications } from './schema.js';

export interface CreateAuthOptions {
  db: AuthDb;
  baseURL: string;
  appURL: string;
  secret: string;
  googleClientId: string;
  googleClientSecret: string;
  isProduction: boolean;
}

export function createAuth(options: CreateAuthOptions) {
  const hasGoogle =
    options.googleClientId.trim().length > 0 && options.googleClientSecret.trim().length > 0;

  const trustedOrigins = Array.from(
    new Set([options.baseURL, options.appURL].map((url) => new URL(url).origin)),
  );

  return betterAuth({
    appName: 'La Taverne',
    baseURL: options.baseURL,
    basePath: '/api/auth',
    secret: options.secret,
    trustedOrigins,
    database: drizzleAdapter(options.db, {
      provider: 'pg',
      usePlural: true,
      schema: {
        users,
        sessions,
        accounts,
        verifications,
      },
    }),
    // V1: Google OAuth + Invité uniquement (aucun e-mail/mot de passe ni reset postfix).
    emailAndPassword: {
      enabled: false,
    },
    ...(hasGoogle
      ? {
          socialProviders: {
            google: {
              clientId: options.googleClientId.trim(),
              clientSecret: options.googleClientSecret.trim(),
            },
          },
        }
      : {}),
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ['google'],
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 jours
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      useSecureCookies: options.isProduction,
      database: {
        generateId: 'uuid',
      },
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        secure: options.isProduction,
      },
    },
    onAPIError: {
      errorURL: '/?auth_error=oauth_failed',
    },
  });
}

export type AppAuth = ReturnType<typeof createAuth>;
