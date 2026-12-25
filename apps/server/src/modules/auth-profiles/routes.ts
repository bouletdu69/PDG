import { createApiError } from '@cdi/shared';
import { createFeedbackSchema, feedbackIdSchema } from '@cdi/shared/feedback';
import {
  favoriteGameSlugSchema,
  sanitizeReturnTo,
  updateProfileSchema,
  type ProfileData,
} from '@cdi/shared/profile';
import { gameSessionInputSchema } from '@cdi/shared/session';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { isDbUnavailableError } from './db.js';
import type { ProfileService } from './profileService.js';

export const DB_UNAVAILABLE_MESSAGE =
  'Base de données momentanément indisponible. Les jeux locaux restent ouverts.';
export const UNAUTHENTICATED_MESSAGE = 'Connexion requise pour accéder à ce profil.';

export interface AuthSessionUser {
  readonly id: string;
}

export interface AuthProfilesController {
  readonly ensureReady: () => Promise<boolean>;
  readonly isDbReachable: () => Promise<boolean>;
  readonly getSessionUser: (request: FastifyRequest) => Promise<AuthSessionUser | null>;
  readonly getSessionUserFromCookieHeader?: (
    cookieHeader: string | undefined,
  ) => Promise<AuthSessionUser | null>;
  readonly handleAuthRequest: (request: Request) => Promise<Response>;
  readonly getSignOutSetCookies: (request: FastifyRequest) => Promise<string[]>;
  readonly profileService: ProfileService;
  readonly rateLimitMax?: number;
  readonly googleEnabled?: boolean;
}

function toWebHeaders(request: FastifyRequest): Headers {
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

function buildRequestOrigin(request: FastifyRequest): string {
  const proto = request.protocol === 'https' ? 'https' : 'http';
  const rawHost = request.headers.host ?? '127.0.0.1';
  const safeHost = Array.isArray(rawHost) ? (rawHost[0] ?? '127.0.0.1') : rawHost;
  return `${proto}://${safeHost}`;
}

function sanitizeAuthBody(rawBody: unknown): unknown {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return rawBody;
  }
  const clone: Record<string, unknown> = { ...(rawBody as Record<string, unknown>) };
  for (const key of ['callbackURL', 'errorCallbackURL', 'newUserCallbackURL'] as const) {
    if (typeof clone[key] === 'string') {
      clone[key] = sanitizeReturnTo(clone[key]);
    }
  }
  return clone;
}

function sanitizeAuthQuery(url: URL): void {
  for (const key of ['callbackURL', 'errorCallbackURL', 'newUserCallbackURL', 'returnTo'] as const) {
    if (url.searchParams.has(key)) {
      url.searchParams.set(key, sanitizeReturnTo(url.searchParams.get(key)));
    }
  }
}

function sendDbUnavailable(reply: FastifyReply) {
  return reply.code(503).send(createApiError('DB_UNAVAILABLE', DB_UNAVAILABLE_MESSAGE));
}

function applySetCookies(reply: FastifyReply, setCookies: readonly string[]): void {
  if (setCookies.length === 0) return;
  reply.header('set-cookie', setCookies);
}

function buildClearCookieFallbacks(isSecure: boolean): string[] {
  const names = [
    'better-auth.session_token',
    'better-auth.session_data',
    ...(isSecure
      ? ['__Secure-better-auth.session_token', '__Secure-better-auth.session_data']
      : []),
  ];
  return names.map((name) => {
    const secureFlag = name.startsWith('__Secure-') || isSecure ? '; Secure' : '';
    return `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secureFlag}`;
  });
}

function sanitizeRedirectLocation(location: string, origin: string): string {
  // Preserve external OAuth authorization URLs (accounts.google.com) untouched.
  if (location.startsWith('https://accounts.google.com/')) {
    return location;
  }
  try {
    const normalizedOrigin = new URL(origin).origin;
    const parsed = new URL(location, normalizedOrigin);
    if (parsed.origin === normalizedOrigin) {
      return sanitizeReturnTo(`${parsed.pathname}${parsed.search}${parsed.hash}`);
    }
    return '/?auth_error=oauth_failed';
  } catch {
    return sanitizeReturnTo(location);
  }
}

function normalizeAuthErrorBody(status: number, rawText: string): string {
  try {
    const parsed = JSON.parse(rawText) as {
      error?: { code?: unknown; message?: unknown };
      code?: unknown;
      message?: unknown;
    };
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.error &&
      typeof parsed.error === 'object' &&
      typeof parsed.error.code === 'string' &&
      typeof parsed.error.message === 'string'
    ) {
      return rawText;
    }
    const rawCode =
      typeof parsed?.code === 'string' && parsed.code.trim().length > 0
        ? parsed.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_')
        : status >= 500
          ? 'AUTH_ERROR'
          : 'INVALID_REQUEST';
    const rawMessage =
      typeof parsed?.message === 'string' && parsed.message.trim().length > 0
        ? parsed.message.trim()
        : status >= 500
          ? 'Connexion impossible pour le moment.'
          : 'Requête d\'authentification invalide.';
    return JSON.stringify(createApiError(rawCode, rawMessage));
  } catch {
    return JSON.stringify(
      createApiError(
        status >= 500 ? 'AUTH_ERROR' : 'INVALID_REQUEST',
        status >= 500
          ? 'Connexion impossible pour le moment.'
          : 'Requête d\'authentification invalide.',
      ),
    );
  }
}

function isJsonResponse(response: Response): boolean {
  const ct = response.headers.get('content-type') ?? '';
  return ct.includes('application/json');
}

export async function registerAuthProfilesRoutes(
  app: FastifyInstance,
  controller: AuthProfilesController,
): Promise<void> {
  const authRateLimit = {
    max: controller.rateLimitMax ?? 30,
    timeWindow: '1 minute',
  };

  app.get(
    '/api/auth/providers',
    {
      config: { rateLimit: authRateLimit },
    },
    async (_request, reply) => {
      const ready = await controller.ensureReady();
      if (!ready) {
        return sendDbUnavailable(reply);
      }
      return {
        google: controller.googleEnabled ?? false,
        guest: true,
      };
    },
  );

  app.all(
    '/api/auth/*',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      const ready = await controller.ensureReady();
      if (!ready) {
        return sendDbUnavailable(reply);
      }

      const origin = buildRequestOrigin(request);
      const url = new URL(request.url, origin);
      sanitizeAuthQuery(url);

      const headers = toWebHeaders(request);
      let body: string | undefined;

      if (request.method !== 'GET' && request.method !== 'HEAD' && request.body !== undefined) {
        const sanitized = sanitizeAuthBody(request.body);
        body = typeof sanitized === 'string' ? sanitized : JSON.stringify(sanitized);
        if (!headers.has('content-type')) {
          headers.set('content-type', 'application/json');
        }
        headers.delete('content-length');
        headers.delete('transfer-encoding');
      }

      let response: Response;
      try {
        const webReq = new Request(url.toString(), {
          method: request.method,
          headers,
          ...(body !== undefined ? { body } : {}),
        });
        response = await controller.handleAuthRequest(webReq);
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('AUTH_ERROR', 'Connexion impossible pour le moment.'));
      }

      // If Better Auth swallowed a DB connection error into a 5xx, normalize to 503 DB_UNAVAILABLE.
      if (response.status >= 500) {
        if (!(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
      }

      const setCookies =
        typeof response.headers.getSetCookie === 'function'
          ? response.headers.getSetCookie()
          : [];
      applySetCookies(reply, setCookies);

      response.headers.forEach((value, key) => {
        const lower = key.toLowerCase();
        if (lower === 'set-cookie' || lower === 'content-length' || lower === 'transfer-encoding') {
          return;
        }
        if (lower === 'location') {
          reply.header('location', sanitizeRedirectLocation(value, origin));
          return;
        }
        reply.header(key, value);
      });

      const responseText = await response.text();
      if (response.status >= 400) {
        reply.type('application/json; charset=utf-8');
        return reply
          .code(response.status)
          .send(normalizeAuthErrorBody(response.status, responseText));
      }
      if (isJsonResponse(response) && responseText.length > 0) {
        reply.type('application/json; charset=utf-8');
      }
      return reply.code(response.status).send(responseText.length > 0 ? responseText : undefined);
    },
  );

  app.get(
    '/api/profile',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const profile: ProfileData | null = await controller.profileService.getOrCreateProfile(
          user.id,
        );
        if (!profile) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        return reply.code(200).send(profile);
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', 'Impossible de charger le profil.'));
      }
    },
  );

  app.patch(
    '/api/profile',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const parsed = updateProfileSchema.safeParse(request.body);
        if (!parsed.success) {
          const message =
            parsed.error.issues[0]?.message ?? 'Informations de profil invalides.';
          return reply.code(400).send(createApiError('INVALID_PROFILE', message));
        }

        const updated = await controller.profileService.updateProfile(user.id, parsed.data);
        if (!updated) {
          return reply.code(404).send(createApiError('PROFILE_NOT_FOUND', 'Profil introuvable.'));
        }
        return reply.code(200).send(updated);
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', 'Impossible de mettre à jour le profil.'));
      }
    },
  );

  app.delete(
    '/api/profile',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }

        const deleted = await controller.profileService.deleteAccountAndData(user.id);
        if (!deleted) {
          return reply.code(404).send(createApiError('PROFILE_NOT_FOUND', 'Compte introuvable.'));
        }

        let signOutCookies: string[] = [];
        try {
          signOutCookies = await controller.getSignOutSetCookies(request);
        } catch {
          // Best-effort cookie expiry headers even if session row was already cascade-deleted.
        }
        const clearCookies =
          signOutCookies.length > 0
            ? signOutCookies
            : buildClearCookieFallbacks(request.protocol === 'https');
        applySetCookies(reply, clearCookies);

        return reply.code(200).send({ deleted: true });
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', 'Impossible de supprimer le compte.'));
      }
    },
  );

  app.get(
    '/api/profile/favorites',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const favorites = await controller.profileService.listFavorites(user.id);
        return reply.code(200).send({ favorites });
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', 'Impossible de charger les favoris.'));
      }
    },
  );

  app.put<{ Params: { gameSlug: string } }>(
    '/api/profile/favorites/:gameSlug',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const parsedSlug = favoriteGameSlugSchema.safeParse(request.params.gameSlug);
        if (!parsedSlug.success) {
          const message = parsedSlug.error.issues[0]?.message ?? 'Jeu inconnu du catalogue.';
          return reply.code(400).send(createApiError('INVALID_FAVORITE', message));
        }
        const favorites = await controller.profileService.addFavorite(user.id, parsedSlug.data);
        return reply.code(200).send({ favorites });
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', 'Impossible de mettre à jour les favoris.'));
      }
    },
  );

  app.delete<{ Params: { gameSlug: string } }>(
    '/api/profile/favorites/:gameSlug',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const parsedSlug = favoriteGameSlugSchema.safeParse(request.params.gameSlug);
        if (!parsedSlug.success) {
          const message = parsedSlug.error.issues[0]?.message ?? 'Jeu inconnu du catalogue.';
          return reply.code(400).send(createApiError('INVALID_FAVORITE', message));
        }
        const favorites = await controller.profileService.removeFavorite(user.id, parsedSlug.data);
        return reply.code(200).send({ favorites });
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', 'Impossible de supprimer le favori.'));
      }
    },
  );

  app.get(
    '/api/profile/sessions',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const sessions = await controller.profileService.listFinishedSessions(user.id);
        return reply.code(200).send({ sessions });
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', "Impossible de charger l'historique."));
      }
    },
  );

  app.get(
    '/api/profile/stats',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        return reply.code(200).send(await controller.profileService.getStats(user.id));
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', 'Impossible de charger les stats.'));
      }
    },
  );

  app.post(
    '/api/profile/sessions',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const parsed = gameSessionInputSchema.safeParse(request.body);
        if (!parsed.success) {
          const message = parsed.error.issues[0]?.message ?? 'Données de partie invalides.';
          return reply.code(400).send(createApiError('INVALID_SESSION', message));
        }
        if (parsed.data.status !== 'terminee') {
          return reply.code(200).send({
            archived: false,
            reason: 'SESSION_IGNORED',
          });
        }
        const result = await controller.profileService.archiveFinishedSession(user.id, parsed.data);
        return reply.code(result.archived ? 201 : 200).send(result);
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('PROFILE_ERROR', "Impossible d'enregistrer la partie."));
      }
    },
  );

  const FEEDBACK_POST_WINDOW_MS = 10 * 60 * 1000;
  const FEEDBACK_POST_MAX_PER_USER = 10;
  const FEEDBACK_POST_MAX_TRACKED_USERS = 1000;
  const feedbackPostHistory = new Map<string, number[]>();

  function consumeFeedbackPostQuota(userId: string): boolean {
    const now = Date.now();
    const cutoff = now - FEEDBACK_POST_WINDOW_MS;
    if (!feedbackPostHistory.has(userId) && feedbackPostHistory.size >= FEEDBACK_POST_MAX_TRACKED_USERS) {
      for (const [trackedId, timestamps] of feedbackPostHistory.entries()) {
        const recent = timestamps.filter((ts) => ts > cutoff);
        if (recent.length === 0) {
          feedbackPostHistory.delete(trackedId);
        } else {
          feedbackPostHistory.set(trackedId, recent);
        }
      }
      if (feedbackPostHistory.size >= FEEDBACK_POST_MAX_TRACKED_USERS) {
        const oldestKey = feedbackPostHistory.keys().next().value;
        if (oldestKey !== undefined) {
          feedbackPostHistory.delete(oldestKey);
        }
      }
    }
    const recent = (feedbackPostHistory.get(userId) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= FEEDBACK_POST_MAX_PER_USER) {
      feedbackPostHistory.set(userId, recent);
      return false;
    }
    recent.push(now);
    feedbackPostHistory.set(userId, recent);
    return true;
  }

  app.get(
    '/api/feedback',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const items = await controller.profileService.listFeedbackItems(user.id);
        return reply.code(200).send({ items });
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('FEEDBACK_ERROR', 'Impossible de charger les retours.'));
      }
    },
  );

  app.post(
    '/api/feedback',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const parsed = createFeedbackSchema.safeParse(request.body);
        if (!parsed.success) {
          const message = parsed.error.issues[0]?.message ?? 'Données de retour invalides.';
          return reply.code(400).send(createApiError('INVALID_FEEDBACK', message));
        }
        if (!consumeFeedbackPostQuota(user.id)) {
          return reply
            .code(429)
            .send(
              createApiError(
                'FEEDBACK_RATE_LIMIT',
                'Trop de messages envoyés. Réessaie dans quelques minutes.',
              ),
            );
        }
        const item = await controller.profileService.createFeedbackItem(user.id, parsed.data);
        return reply.code(201).send({ item });
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('FEEDBACK_ERROR', "Impossible d'envoyer ton retour."));
      }
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/api/feedback/:id',
    {
      config: { rateLimit: authRateLimit },
    },
    async (request, reply) => {
      try {
        const ready = await controller.ensureReady();
        if (!ready) {
          return sendDbUnavailable(reply);
        }
        const user = await controller.getSessionUser(request);
        if (!user) {
          return reply.code(401).send(createApiError('UNAUTHENTICATED', UNAUTHENTICATED_MESSAGE));
        }
        const parsedId = feedbackIdSchema.safeParse(request.params.id);
        if (!parsedId.success) {
          return reply
            .code(400)
            .send(createApiError('INVALID_FEEDBACK_ID', 'Identifiant de retour invalide.'));
        }
        const deleted = await controller.profileService.deleteFeedbackItem(user.id, parsedId.data);
        if (!deleted) {
          return reply
            .code(404)
            .send(createApiError('FEEDBACK_NOT_FOUND', 'Retour introuvable.'));
        }
        return reply.code(200).send({ deleted: true });
      } catch (error) {
        if (isDbUnavailableError(error) || !(await controller.isDbReachable())) {
          return sendDbUnavailable(reply);
        }
        request.log.error(error);
        return reply
          .code(500)
          .send(createApiError('FEEDBACK_ERROR', 'Impossible de supprimer ce retour.'));
      }
    },
  );
}
