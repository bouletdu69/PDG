import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EnvValidationError, parseServerEnv } from '@cdi/shared';
import { buildApp } from './app.js';
import { createAuthProfilesRuntime } from './modules/auth-profiles/index.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const defaultWebDistDir = path.resolve(currentDir, '../../web/dist');

async function main(): Promise<void> {
  let env;
  try {
    env = parseServerEnv(process.env);
  } catch (error) {
    if (error instanceof EnvValidationError) {
      process.stderr.write(`${error.message}\n`);
    } else {
      process.stderr.write("Erreur inattendue lors de la validation de l'environnement.\n");
    }
    process.exit(1);
  }

  const host = env.HOST ?? (env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
  const webDistDir = env.WEB_DIST_DIR ?? defaultWebDistDir;
  const telemetryDir =
    env.TELEMETRY_DIR && env.TELEMETRY_DIR.trim().length > 0
      ? env.TELEMETRY_DIR.trim()
      : path.resolve(process.cwd(), 'data/telemetry');

  const authProfiles = createAuthProfilesRuntime({
    connectionString: env.DATABASE_URL,
    ...(env.MIGRATIONS_DIR ? { migrationsDir: env.MIGRATIONS_DIR } : {}),
    baseURL: env.BETTER_AUTH_URL,
    appURL: env.APP_URL,
    secret: env.BETTER_AUTH_SECRET,
    googleClientId: env.GOOGLE_CLIENT_ID,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET,
    isProduction: env.NODE_ENV === 'production',
    onLog: (level, message) => {
      const stream = level === 'info' ? process.stdout : process.stderr;
      stream.write(`${JSON.stringify({ level, module: 'auth-profiles', message })}\n`);
    },
  });

  // E02-REQ-01 / E02-REQ-02: execute Drizzle migrations before HTTP bind,
  // degrading cleanly so E01 stays available if cdi-db is temporarily unreachable.
  await authProfiles.database.ensureMigrated();

  const app = await buildApp({
    webDistDir,
    telemetryDir,
    logger: env.NODE_ENV !== 'test',
    authProfiles: authProfiles.controller,
    authProfilesInternal: authProfiles.internalService,
  });

  const shutdown = async () => {
    await app.close();
    await authProfiles.close();
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown();
  });
  process.once('SIGTERM', () => {
    void shutdown();
  });

  await app.listen({ port: env.PORT, host });
}

void main();
