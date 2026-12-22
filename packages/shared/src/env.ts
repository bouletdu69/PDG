import { z } from 'zod';

const httpUrlSchema = z
  .string()
  .min(1, 'URL requise')
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Doit être une URL http:// ou https:// valide' },
  );

const postgresUrlSchema = z
  .string()
  .min(1, 'URL PostgreSQL requise')
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:';
      } catch {
        return false;
      }
    },
    { message: 'Doit être une URL postgres:// ou postgresql:// valide' },
  );

const portSchema = z
  .string()
  .regex(/^\d+$/, 'Doit être un entier compris entre 1 et 65535')
  .transform((value) => Number.parseInt(value, 10))
  .refine((port) => Number.isInteger(port) && port >= 1 && port <= 65535, {
    message: 'Doit être un port compris entre 1 et 65535',
  });

const optionalBooleanStringSchema = z
  .enum(['true', 'false'], {
    error: 'Doit valoir "true" ou "false"',
  })
  .optional()
  .transform((value) => (value === undefined ? undefined : value === 'true'));

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test'], {
    error: 'Doit valoir "development", "production" ou "test"',
  }),
  PORT: portSchema,
  APP_URL: httpUrlSchema,
  BETTER_AUTH_URL: httpUrlSchema,
  DATABASE_URL: postgresUrlSchema,
  BETTER_AUTH_SECRET: z.string().trim().min(1, 'Secret requis'),
  POSTGRES_DB: z.string().trim().min(1, 'Nom de base requis'),
  POSTGRES_USER: z.string().trim().min(1, 'Utilisateur PostgreSQL requis'),
  POSTGRES_PASSWORD: z.string().trim().min(1, 'Mot de passe PostgreSQL requis'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  HOST: z.string().trim().min(1, 'Hôte non vide requis').optional(),
  WEB_DIST_DIR: z.string().trim().min(1, 'Chemin web dist non vide requis').optional(),
  PUBLIC_RELEASE: optionalBooleanStringSchema,
  INV7_BLACKLIST_PATH: z.string().optional(),
  TELEMETRY_DIR: z.string().optional(),
  MIGRATIONS_DIR: z.string().trim().min(1, 'Chemin des migrations non vide requis').optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvValidationError extends Error {
  public readonly invalidKeys: readonly string[];

  constructor(message: string, invalidKeys: readonly string[]) {
    super(message);
    this.name = 'EnvValidationError';
    this.invalidKeys = invalidKeys;
  }
}

export function formatEnvIssues(issues: readonly z.core.$ZodIssue[]): string {
  const lines = issues.map((issue) => {
    const key = issue.path.length > 0 ? issue.path.join('.') : 'env';
    return `- ${key}: ${issue.message}`;
  });
  return `Configuration d'environnement invalide :\n${lines.join('\n')}`;
}

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(raw);
  if (!result.success) {
    const invalidKeys = Array.from(
      new Set(result.error.issues.map((issue) => (issue.path.length > 0 ? issue.path.join('.') : 'env'))),
    );
    throw new EnvValidationError(formatEnvIssues(result.error.issues), invalidKeys);
  }
  return result.data;
}
