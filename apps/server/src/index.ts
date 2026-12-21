import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EnvValidationError, parseServerEnv } from '@cdi/shared';
import { buildApp } from './app.js';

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

  const app = await buildApp({
    webDistDir,
    telemetryDir,
    logger: env.NODE_ENV !== 'test',
  });

  const shutdown = async () => {
    await app.close();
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
