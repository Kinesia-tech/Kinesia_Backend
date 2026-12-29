import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

function resolveTestDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }
  const user = process.env.POSTGRES_USER;
  const password = process.env.POSTGRES_PASSWORD;
  const port = process.env.POSTGRES_PORT ?? '5433';
  if (user && password) {
    return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@localhost:${port}/kinesia_test`;
  }
  return '';
}

// Integration and e2e tests need PostgreSQL: `docker compose up -d` locally, a service container in CI.
export default defineConfig({
  test: {
    root: './',
    include: ['test/e2e/**/*.e2e-spec.ts', 'test/integration/**/*.int-spec.ts'],
    // The suites share one database.
    fileParallelism: false,
    // Starting the application runs every migration, and each stage adds one.
    hookTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      PORT: '3000',
      DATABASE_URL: resolveTestDatabaseUrl(),
      DATABASE_SSL: 'false',
      CORS_ORIGINS: 'http://localhost:5173',
      SWAGGER_ENABLED: 'true',
      JWT_ACCESS_SECRET: 'only-for-tests-only-for-tests-only-for-tests',
      FRONTEND_URL: 'http://localhost:5173',
      COOKIE_SAME_SITE: 'lax',
      COOKIE_SECURE: 'false',
      EMAIL_PROVIDER: 'console',
      // Nothing listens there: tests that need files start their own local server.
      STORAGE_ENDPOINT: 'http://127.0.0.1:9',
      STORAGE_REGION: 'test',
      STORAGE_BUCKET_NAME: 'test',
      STORAGE_ACCESS_KEY_ID: 'test',
      STORAGE_SECRET_ACCESS_KEY: 'test',
    },
  },
});
