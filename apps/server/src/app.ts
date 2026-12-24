import path from 'node:path';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { createApiError } from '@cdi/shared';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  registerAuthProfilesRoutes,
  type AuthProfilesController,
} from './modules/auth-profiles/routes.js';
import type { AuthProfilesInternalService } from './modules/auth-profiles/service.js';
import { registerRatoSocket, type RatoModuleOptions } from './modules/rato/registerRatoSocket.js';
import { registerRoomsSocket, type RoomsModuleOptions } from './modules/rooms/index.js';
import { registerTelemetryRoute } from './modules/telemetry/telemetryRoute.js';
import { createTelemetryStore } from './modules/telemetry/telemetryStore.js';

export interface BuildAppOptions {
  webDistDir: string;
  logger?: boolean;
  rateLimitMax?: number;
  telemetryDir?: string;
  telemetryRateLimitMax?: number;
  telemetryRetentionDays?: number;
  telemetryNow?: () => Date;
  authProfiles?: AuthProfilesController;
  authProfilesInternal?: AuthProfilesInternalService;
  rooms?: Omit<RoomsModuleOptions, 'authProfiles' | 'authProfilesInternal'>;
  rato?: RatoModuleOptions;
}

const NO_CACHE_FILES = new Set(['index.html', 'manifest.webmanifest', 'sw.js', 'registerSW.js']);

const STATIC_EXTENSION_RE = /\.(?:js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|json|webmanifest|txt)$/i;

function resolveCacheControl(filePath: string, webDistDir: string): string {
  const normalizedRoot = path.resolve(webDistDir);
  const normalizedFile = path.resolve(filePath);
  const relative = path.relative(normalizedRoot, normalizedFile).split(path.sep).join('/');

  if (relative.startsWith('assets/')) {
    return 'public, max-age=31536000, immutable';
  }
  const baseName = path.posix.basename(relative);
  if (NO_CACHE_FILES.has(baseName)) {
    return 'no-cache';
  }
  return 'public, max-age=86400';
}

function getPathname(url: string): string {
  const queryIndex = url.indexOf('?');
  return queryIndex === -1 ? url : url.slice(0, queryIndex);
}

function isExcludedFromSpaFallback(pathname: string): boolean {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/socket.io' ||
    pathname.startsWith('/socket.io/')
  );
}

function isLikelyStaticAssetRequest(pathname: string): boolean {
  return pathname.startsWith('/assets/') || STATIC_EXTENSION_RE.test(pathname);
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    trustProxy: true,
    logger: options.logger ?? false,
  });

  await app.register(fastifyRateLimit, {
    global: false,
    max: options.rateLimitMax ?? 120,
    timeWindow: '1 minute',
    errorResponseBuilder: () => ({
      statusCode: 429,
      ...createApiError('RATE_LIMIT_EXCEEDED', 'Trop de requêtes. Réessaie dans un instant.'),
    }),
  });

  app.setErrorHandler((error, _request, reply) => {
    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;

    if (statusCode === 429) {
      void reply.code(429).send(createApiError('RATE_LIMIT_EXCEEDED', 'Trop de requêtes. Réessaie dans un instant.'));
      return;
    }

    if (statusCode >= 400 && statusCode < 500) {
      void reply.code(statusCode).send(createApiError('INVALID_REQUEST', 'Requête invalide.'));
      return;
    }

    app.log.error(error);
    void reply.code(500).send(createApiError('INTERNAL_ERROR', 'Erreur interne du serveur.'));
  });

  app.get('/api/health', async () => {
    return { status: 'ok', service: 'cdi-app' };
  });

  const telemetryStore = createTelemetryStore({
    dir: options.telemetryDir ?? path.resolve(process.cwd(), 'data/telemetry'),
    ...(options.telemetryRetentionDays !== undefined
      ? { retentionDays: options.telemetryRetentionDays }
      : {}),
    ...(options.telemetryNow !== undefined ? { now: options.telemetryNow } : {}),
  });

  await registerTelemetryRoute(app, {
    store: telemetryStore,
    ...(options.telemetryRateLimitMax !== undefined
      ? { rateLimitMax: options.telemetryRateLimitMax }
      : {}),
  });

  if (options.authProfiles) {
    await registerAuthProfilesRoutes(app, options.authProfiles);
  }

  const { io } = registerRoomsSocket(app, {
    telemetryStore,
    ...(options.authProfiles !== undefined ? { authProfiles: options.authProfiles } : {}),
    ...(options.authProfilesInternal !== undefined
      ? { authProfilesInternal: options.authProfilesInternal }
      : {}),
    ...options.rooms,
  });
  registerRatoSocket(app, io, options.rato);

  const resolvedWebDist = path.resolve(options.webDistDir);

  await app.register(fastifyStatic, {
    root: resolvedWebDist,
    prefix: '/',
    wildcard: false,
    index: ['index.html'],
    dotfiles: 'ignore',
    setHeaders(reply, filePath) {
      reply.header('Cache-Control', resolveCacheControl(filePath, resolvedWebDist));
    },
  });

  app.setNotFoundHandler(async (request, reply) => {
    const pathname = getPathname(request.url);

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      return reply.code(404).send(createApiError('NOT_FOUND', 'Route API introuvable.'));
    }

    if (pathname === '/socket.io' || pathname.startsWith('/socket.io/')) {
      return reply.code(404).send(createApiError('NOT_FOUND', 'Point de terminaison temps réel indisponible.'));
    }

    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      !isExcludedFromSpaFallback(pathname) &&
      !isLikelyStaticAssetRequest(pathname)
    ) {
      reply.header('Cache-Control', 'no-cache');
      reply.type('text/html; charset=utf-8');
      return reply.sendFile('index.html', resolvedWebDist);
    }

    return reply.code(404).send(createApiError('NOT_FOUND', 'Ressource introuvable.'));
  });

  return app;
}
