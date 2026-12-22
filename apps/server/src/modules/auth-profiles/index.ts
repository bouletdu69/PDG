import type { FastifyRequest } from 'fastify';
import { createAuth, type CreateAuthOptions } from './auth.js';
import { createDatabase, type CreateDatabaseOptions, type DatabaseHandle } from './db.js';
import { createProfileService } from './profileService.js';
import {
  createAuthProfilesInternalService,
  type AuthProfilesInternalService,
} from './service.js';
import type { AuthProfilesController, AuthSessionUser } from './routes.js';

export { createDatabase, DEFAULT_MIGRATIONS_DIR, isDbUnavailableError } from './db.js';
export type { AuthDb, DatabaseHandle } from './db.js';
export { createAuth } from './auth.js';
export type { AppAuth } from './auth.js';
export { createProfileService } from './profileService.js';
export type { ProfileService } from './profileService.js';
export {
  createAuthProfilesInternalService,
  type AuthProfilesInternalService,
  type ConnectedProfileSummary,
} from './service.js';
export {
  DB_UNAVAILABLE_MESSAGE,
  UNAUTHENTICATED_MESSAGE,
  registerAuthProfilesRoutes,
} from './routes.js';
export type { AuthProfilesController, AuthSessionUser } from './routes.js';
export * from './schema.js';

export interface AuthProfilesRuntime {
  readonly database: DatabaseHandle;
  readonly controller: AuthProfilesController;
  readonly internalService: AuthProfilesInternalService;
  readonly close: () => Promise<void>;
}

export interface CreateAuthProfilesRuntimeOptions
  extends Omit<CreateAuthOptions, 'db'>,
    CreateDatabaseOptions {
  readonly rateLimitMax?: number;
}

function toHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

export function createAuthProfilesRuntime(
  options: CreateAuthProfilesRuntimeOptions,
): AuthProfilesRuntime {
  const database = createDatabase({
    connectionString: options.connectionString,
    ...(options.migrationsDir !== undefined ? { migrationsDir: options.migrationsDir } : {}),
    ...(options.connectionTimeoutMillis !== undefined
      ? { connectionTimeoutMillis: options.connectionTimeoutMillis }
      : {}),
    ...(options.queryTimeoutMillis !== undefined
      ? { queryTimeoutMillis: options.queryTimeoutMillis }
      : {}),
    ...(options.maxConnections !== undefined ? { maxConnections: options.maxConnections } : {}),
    ...(options.onLog !== undefined ? { onLog: options.onLog } : {}),
  });

  const auth = createAuth({
    db: database.db,
    baseURL: options.baseURL,
    appURL: options.appURL,
    secret: options.secret,
    googleClientId: options.googleClientId,
    googleClientSecret: options.googleClientSecret,
    isProduction: options.isProduction,
  });

  const profileService = createProfileService(database.db);
  const internalService = createAuthProfilesInternalService(profileService);

  const googleEnabled =
    options.googleClientId.trim().length > 0 && options.googleClientSecret.trim().length > 0;

  const controller: AuthProfilesController = {
    ensureReady: async () => {
      const migrated = await database.ensureMigrated();
      if (!migrated) {
        return false;
      }
      return database.isReachable();
    },
    isDbReachable: () => database.isReachable(),
    getSessionUser: async (request: FastifyRequest): Promise<AuthSessionUser | null> => {
      const session = await auth.api.getSession({
        headers: toHeaders(request),
      });
      if (!session?.user?.id) {
        return null;
      }
      return { id: session.user.id };
    },
    getSessionUserFromCookieHeader: async (
      cookieHeader: string | undefined,
    ): Promise<AuthSessionUser | null> => {
      if (!cookieHeader || cookieHeader.trim().length === 0) {
        return null;
      }
      try {
        const headers = new Headers({ cookie: cookieHeader });
        const session = await auth.api.getSession({ headers });
        if (!session?.user?.id) {
          return null;
        }
        return { id: session.user.id };
      } catch {
        // Degrade gracefully to guest when cdi-db is unavailable or session cannot be verified.
        return null;
      }
    },
    handleAuthRequest: (request: Request) => auth.handler(request),
    getSignOutSetCookies: async (request: FastifyRequest): Promise<string[]> => {
      const headers = toHeaders(request);
      headers.delete('content-type');
      headers.delete('content-length');
      headers.delete('transfer-encoding');
      const origin = `${request.protocol === 'https' ? 'https' : 'http'}://${
        Array.isArray(request.headers.host)
          ? (request.headers.host[0] ?? '127.0.0.1')
          : (request.headers.host ?? '127.0.0.1')
      }`;
      const signOutReq = new Request(`${origin}/api/auth/sign-out`, {
        method: 'POST',
        headers,
      });
      const response = await auth.handler(signOutReq);
      return typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [];
    },
    profileService,
    ...(options.rateLimitMax !== undefined ? { rateLimitMax: options.rateLimitMax } : {}),
    googleEnabled,
  };

  return {
    database,
    controller,
    internalService,
    close: () => database.close(),
  };
}
