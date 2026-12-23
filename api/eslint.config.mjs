// @ts-check
import eslint from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

const LAYERS = ['domain', 'application', 'infrastructure', 'presentation'];

/** Selector for an element of the given type in the same module as the importing file. */
const sameModule = (type) => ({
  element: { type, captured: { module: '{{ from.element.captured.module }}' } },
});
const anyOf = (...types) => types.map((type) => ({ element: { type } }));

// Clean Architecture boundaries (INSTRUCTIONS §4, DEC-40).
const boundariesConfig = {
  files: ['src/**/*.ts'],
  plugins: { boundaries },
  settings: {
    'import/resolver': {
      typescript: { project: './tsconfig.json' },
    },
    'boundaries/elements': [
      ...LAYERS.map((layer) => ({
        type: layer,
        pattern: `src/modules/*/${layer}`,
        partialMatch: false,
        capture: ['module'],
      })),
      // Files directly in a module folder (<name>.module.ts). Listed after the layers so they win.
      {
        type: 'module-wiring',
        pattern: 'src/modules/*',
        partialMatch: false,
        capture: ['module'],
      },
      ...LAYERS.map((layer) => ({
        type: `shared-${layer}`,
        pattern: `src/shared/${layer}`,
        partialMatch: false,
      })),
      // shared.module.ts. After the shared layers so they win.
      { type: 'shared-wiring', pattern: 'src/shared', partialMatch: false },
      { type: 'config', pattern: 'src/config', partialMatch: false },
      // Command-line seeds start the application, so they come before 'database'.
      { type: 'seeds', pattern: 'src/database/seeds', partialMatch: false },
      { type: 'database', pattern: 'src/database', partialMatch: false },
      // main.ts, app.module.ts and app.setup.ts. Must stay last: it matches everything under src.
      { type: 'app', pattern: 'src', partialMatch: false },
    ],
  },
  rules: {
    'boundaries/dependencies': [
      'error',
      {
        default: 'disallow',
        message:
          '{{ from.element.types.[0] }} must not depend on {{ to.element.types.[0] }} (INSTRUCTIONS §4, DEC-40)',
        policies: [
          {
            from: { element: { type: 'domain' } },
            allow: { to: [sameModule('domain'), ...anyOf('shared-domain')] },
          },
          {
            // Another module is used through its use cases or exported ports, never its repository.
            from: { element: { type: 'application' } },
            allow: {
              to: anyOf(
                'domain',
                'application',
                'shared-domain',
                'shared-application',
              ),
            },
          },
          {
            from: { element: { type: 'infrastructure' } },
            allow: {
              to: [
                sameModule('domain'),
                sameModule('infrastructure'),
                ...anyOf(
                  'shared-domain',
                  'shared-infrastructure',
                  'config',
                  'database',
                ),
              ],
            },
          },
          {
            from: { element: { type: 'presentation' } },
            allow: {
              to: [
                sameModule('domain'),
                sameModule('application'),
                ...anyOf(
                  'shared-domain',
                  'shared-application',
                  'shared-presentation',
                ),
              ],
            },
          },
          {
            from: { element: { type: 'module-wiring' } },
            allow: {
              to: [
                ...LAYERS.map((layer) => sameModule(layer)),
                ...anyOf(
                  // Other modules: their use cases and ports, never their adapters.
                  'domain',
                  'application',
                  'module-wiring',
                  'shared-wiring',
                  ...LAYERS.map((layer) => `shared-${layer}`),
                  'config',
                  'database',
                ),
              ],
            },
          },
          {
            from: { element: { type: 'shared-domain' } },
            allow: { to: anyOf('shared-domain') },
          },
          {
            from: { element: { type: 'shared-application' } },
            allow: { to: anyOf('shared-domain', 'shared-application') },
          },
          {
            from: { element: { type: 'shared-infrastructure' } },
            allow: {
              to: anyOf(
                'shared-domain',
                'shared-infrastructure',
                'config',
                'database',
              ),
            },
          },
          {
            from: { element: { type: 'shared-presentation' } },
            allow: {
              to: anyOf(
                'shared-domain',
                'shared-application',
                'shared-presentation',
              ),
            },
          },
          {
            from: { element: { type: 'shared-wiring' } },
            allow: {
              to: anyOf(...LAYERS.map((layer) => `shared-${layer}`), 'config'),
            },
          },
          {
            // Seeds are an entry point, like presentation: use cases only, never infrastructure.
            from: { element: { type: 'seeds' } },
            allow: {
              to: anyOf(
                'seeds',
                'app',
                'application',
                'domain',
                'shared-domain',
                'config',
              ),
            },
          },
          {
            from: { element: { type: 'config' } },
            allow: { to: anyOf('config') },
          },
          {
            from: { element: { type: 'database' } },
            allow: { to: anyOf('database', 'config') },
          },
          {
            from: { element: { type: 'app' } },
            allow: { to: { element: { type: '*' } } },
          },
        ],
      },
    ],
  },
};

// domain and application stay free of frameworks: no NestJS, TypeORM, validation or HTTP libraries.
const frameworkFreeLayers = {
  files: [
    'src/modules/*/domain/**/*.ts',
    'src/modules/*/application/**/*.ts',
    'src/shared/domain/**/*.ts',
    'src/shared/application/**/*.ts',
  ],
  ignores: ['**/*.spec.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              '@nestjs/*',
              'typeorm',
              'typeorm/*',
              'pg',
              'class-validator',
              'class-transformer',
              'express',
              '@aws-sdk/*',
            ],
            message:
              'domain and application must not import frameworks or drivers (INSTRUCTIONS §4, DEC-40).',
          },
        ],
      },
    ],
  },
};

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'node_modules/**'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    files: ['**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
  },
  boundariesConfig,
  frameworkFreeLayers,
  prettier,
);
