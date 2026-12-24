import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: './',
    include: ['src/**/*.spec.ts', 'test/architecture/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      // INSTRUCTIONS §14: at least 90 % in domain and application.
      include: [
        'src/modules/*/domain/**/*.ts',
        'src/modules/*/application/**/*.ts',
        'src/shared/domain/**/*.ts',
        'src/shared/application/**/*.ts',
      ],
      exclude: ['**/*.spec.ts'],
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
      reporter: ['text', 'html'],
    },
  },
});
