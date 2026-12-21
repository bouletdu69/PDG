import { getCatalogCounts } from '@cdi/shared';
import type { BetterAuthOptions } from 'better-auth';
import { getTableName } from 'drizzle-orm';
import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { ServerOptions as SocketServerOptions } from 'socket.io';
import { z } from 'zod';

/**
 * Porte de validation technique (tâche 0 de E01) :
 * vérifie la compilation croisée de Drizzle ORM, Better Auth, Socket.IO, Zod et @cdi/shared
 * sans ouvrir de connexion DB ni exposer de route /api/auth/* avant E02.
 */
export const stackCheckTable = pgTable('stack_check_placeholder', {
  id: text('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});

export const stackCheckSchema = z.object({
  ok: z.boolean(),
  totalCount: z.number().int().nonnegative(),
});

export function verifyStackTypes(): {
  readonly schema: z.infer<typeof stackCheckSchema>;
  readonly hasAuthType: boolean;
  readonly hasSocketType: boolean;
  readonly tableName: string;
} {
  const counts = getCatalogCounts();
  const parsed = stackCheckSchema.parse({ ok: true, totalCount: counts.totalCount });

  const authOptionsShape: Pick<BetterAuthOptions, 'appName'> = {
    appName: 'La Taverne',
  };

  const socketOptionsShape: Pick<SocketServerOptions, 'path'> = {
    path: '/socket.io',
  };

  return {
    schema: parsed,
    hasAuthType: Boolean(authOptionsShape.appName),
    hasSocketType: Boolean(socketOptionsShape.path),
    tableName: getTableName(stackCheckTable),
  };
}
