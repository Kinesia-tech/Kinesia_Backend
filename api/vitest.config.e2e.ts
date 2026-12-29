import { defineConfig } from 'vitest/config';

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
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgresql://kinesia:kinesia@localhost:5433/kinesia_test',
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
