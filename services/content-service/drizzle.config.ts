import { defineConfig } from 'drizzle-kit';
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/infrastructure/persistence/schema.ts',
  out: './drizzle',
  schemaFilter: ['core', 'content'],
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://cms:cms@localhost:5432/cms',
  },
});
