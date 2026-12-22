import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { authSchema } from './schema.js';

const { Pool } = pg;

export type AuthDb = NodePgDatabase<typeof authSchema>;

export interface DatabaseHandle {
  readonly pool: pg.Pool;
  readonly db: AuthDb;
  readonly ensureMigrated: () => Promise<boolean>;
  readonly isReachable: () => Promise<boolean>;
  readonly close: () => Promise<void>;
}

const DB_UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'ETIMEDOUT',
  'EPIPE',
  '08000',
  '08001',
  '08003',
  '08004',
  '08006',
  '08007',
  '08P01',
  '57P01',
  '57P02',
  '57P03',
  '53300',
]);

const DB_UNAVAILABLE_MESSAGE_RE =
  /ECONNREFUSED|ECONNRESET|ENOTFOUND|ETIMEDOUT|Connection terminated|timeout expired|connect.*refused|database system is shutting down|database system is starting up/i;

export function isDbUnavailableError(error: unknown, depth = 0): boolean {
  if (!error || depth > 5) {
    return false;
  }
  if (typeof error !== 'object') {
    return typeof error === 'string' && DB_UNAVAILABLE_MESSAGE_RE.test(error);
  }
  const err = error as {
    code?: unknown;
    message?: unknown;
    cause?: unknown;
    errors?: unknown;
  };
  if (typeof err.code === 'string' && DB_UNAVAILABLE_CODES.has(err.code)) {
    return true;
  }
  if (typeof err.message === 'string' && DB_UNAVAILABLE_MESSAGE_RE.test(err.message)) {
    return true;
  }
  if (err.cause && isDbUnavailableError(err.cause, depth + 1)) {
    return true;
  }
  if (Array.isArray(err.errors)) {
    return err.errors.some((nested) => isDbUnavailableError(nested, depth + 1));
  }
  return false;
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_MIGRATIONS_DIR = path.resolve(currentDir, '../../../drizzle');

export interface CreateDatabaseOptions {
  connectionString: string;
  migrationsDir?: string;
  connectionTimeoutMillis?: number;
  queryTimeoutMillis?: number;
  maxConnections?: number;
  onLog?: (level: 'info' | 'warn' | 'error', message: string) => void;
}

export function createDatabase(options: CreateDatabaseOptions): DatabaseHandle {
  const migrationsDir = options.migrationsDir ?? DEFAULT_MIGRATIONS_DIR;
  const log = options.onLog ?? (() => {});

  const pool = new Pool({
    connectionString: options.connectionString,
    max: options.maxConnections ?? 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: options.connectionTimeoutMillis ?? 2_000,
    query_timeout: options.queryTimeoutMillis ?? 3_000,
    statement_timeout: options.queryTimeoutMillis ?? 3_000,
  });

  // Prevent unhandled idle client errors from crashing cdi-app when cdi-db stops.
  pool.on('error', (error) => {
    log('warn', `Pool PostgreSQL interrompu : ${error.message}`);
  });

  const db: AuthDb = drizzle(pool, { schema: authSchema });

  let migrated = false;
  let migrationPromise: Promise<boolean> | null = null;

  async function isReachable(): Promise<boolean> {
    try {
      await pool.query('SELECT 1');
      return true;
    } catch (error) {
      if (!isDbUnavailableError(error)) {
        log('warn', `Vérification PostgreSQL échouée : ${error instanceof Error ? error.message : 'erreur'}`);
      }
      return false;
    }
  }

  async function ensureMigrated(): Promise<boolean> {
    if (migrated) {
      return true;
    }
    if (migrationPromise) {
      return migrationPromise;
    }
    migrationPromise = (async () => {
      try {
        await migrate(db, { migrationsFolder: migrationsDir });
        migrated = true;
        log('info', 'Migrations Drizzle appliquées sur cdi-db.');
        return true;
      } catch (error) {
        if (isDbUnavailableError(error)) {
          log(
            'warn',
            'cdi-db indisponible — migrations différées et mode dégradé E01 actif.',
          );
          return false;
        }
        log(
          'error',
          `Échec des migrations Drizzle : ${error instanceof Error ? error.message : 'erreur inconnue'}`,
        );
        return false;
      } finally {
        migrationPromise = null;
      }
    })();

    return migrationPromise;
  }

  async function close(): Promise<void> {
    await pool.end().catch(() => {});
  }

  return {
    pool,
    db,
    ensureMigrated,
    isReachable,
    close,
  };
}
