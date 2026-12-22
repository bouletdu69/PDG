import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './src/modules/auth-profiles/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://cdi:cdi@127.0.0.1:5432/cdi',
  },
});
