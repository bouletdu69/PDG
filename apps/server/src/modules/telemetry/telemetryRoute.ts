import { createApiError } from '@cdi/shared';
import { TELEMETRY_BODY_LIMIT_BYTES, telemetryBatchSchema } from '@cdi/shared/telemetry';
import type { FastifyInstance } from 'fastify';
import type { TelemetryStore } from './telemetryStore.js';

export interface RegisterTelemetryRouteOptions {
  store: TelemetryStore;
  rateLimitMax?: number;
}

export async function registerTelemetryRoute(
  app: FastifyInstance,
  options: RegisterTelemetryRouteOptions,
): Promise<void> {
  await app.register(async (scope) => {
    // Allow sendBeacon text/plain JSON payloads without HTTP 415.
    scope.addContentTypeParser('text/plain', { parseAs: 'string' }, (_request, body, done) => {
      if (typeof body !== 'string') {
        done(new Error('Corps texte attendu.'), undefined);
        return;
      }
      try {
        done(null, JSON.parse(body));
      } catch {
        const parseError = Object.assign(new Error('JSON invalide.'), { statusCode: 400 });
        done(parseError, undefined);
      }
    });

    scope.post(
      '/api/telemetry',
      {
        bodyLimit: TELEMETRY_BODY_LIMIT_BYTES,
        config: {
          rateLimit: {
            max: options.rateLimitMax ?? 60,
            timeWindow: '1 minute',
          },
        },
      },
      async (request, reply) => {
        const parsed = telemetryBatchSchema.safeParse(request.body);
        if (!parsed.success) {
          return reply
            .code(400)
            .send(createApiError('INVALID_PAYLOAD', 'Événements de télémétrie invalides.'));
        }

        try {
          const result = await options.store.appendEvents(parsed.data.events);
          return reply.code(202).send({ accepted: result.written });
        } catch (error) {
          request.log.error(error);
          return reply
            .code(500)
            .send(
              createApiError('TELEMETRY_WRITE_ERROR', "Impossible d'enregistrer la télémétrie."),
            );
        }
      },
    );
  });
}
