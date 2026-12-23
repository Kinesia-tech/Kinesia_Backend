import { ESLint, type Linter } from 'eslint';
import { join } from 'node:path';
import tseslint from 'typescript-eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const apiRoot = join(import.meta.dirname, '..', '..');
const ADAPTER =
  'src/modules/health/infrastructure/typeorm-database-health.adapter.js';

/** Lints a snippet as if it lived at `filePath`, with the project's real configuration. */
async function lint(
  eslint: ESLint,
  filePath: string,
  code: string,
): Promise<Linter.LintMessage[]> {
  const [result] = await eslint.lintText(code, {
    filePath: join(apiRoot, filePath),
  });
  return result?.messages ?? [];
}

function ruleIds(messages: Linter.LintMessage[]): (string | null)[] {
  return messages.map((message) => message.ruleId);
}

// The first test loads ESLint with the whole configuration.
describe(
  'layer boundaries (INSTRUCTIONS §4, DEC-40)',
  { timeout: 30_000 },
  () => {
    let eslint: ESLint;

    beforeAll(() => {
      eslint = new ESLint({
        cwd: apiRoot,
        // The snippets use paths that do not exist on disk, so type-aware rules are turned off.
        overrideConfig: [
          tseslint.configs.disableTypeChecked,
          { rules: { '@typescript-eslint/no-unused-vars': 'off' } },
        ],
      });
    });

    it('rejects domain importing infrastructure', async () => {
      const messages = await lint(
        eslint,
        'src/modules/health/domain/sample.ts',
        `import { TypeormDatabaseHealthAdapter } from '../infrastructure/typeorm-database-health.adapter.js';\nexport const x = TypeormDatabaseHealthAdapter;\n`,
      );
      expect(ruleIds(messages)).toContain('boundaries/dependencies');
    });

    it('rejects domain importing NestJS', async () => {
      const messages = await lint(
        eslint,
        'src/modules/health/domain/sample.ts',
        `import { Injectable } from '@nestjs/common';\nexport const x = Injectable;\n`,
      );
      expect(ruleIds(messages)).toContain('no-restricted-imports');
    });

    it('rejects application importing TypeORM', async () => {
      const messages = await lint(
        eslint,
        'src/modules/health/application/sample.ts',
        `import { DataSource } from 'typeorm';\nexport const x = DataSource;\n`,
      );
      expect(ruleIds(messages)).toContain('no-restricted-imports');
    });

    it('rejects presentation importing infrastructure', async () => {
      const messages = await lint(
        eslint,
        'src/modules/health/presentation/sample.ts',
        `import { TypeormDatabaseHealthAdapter } from '../infrastructure/typeorm-database-health.adapter.js';\nexport const x = TypeormDatabaseHealthAdapter;\n`,
      );
      expect(ruleIds(messages)).toContain('boundaries/dependencies');
    });

    it("rejects a module using another module's infrastructure", async () => {
      const messages = await lint(
        eslint,
        'src/modules/other/application/sample.ts',
        `import { TypeormDatabaseHealthAdapter } from '../../../${ADAPTER.slice('src/'.length)}';\nexport const x = TypeormDatabaseHealthAdapter;\n`,
      );
      expect(ruleIds(messages)).toContain('boundaries/dependencies');
    });

    it('rejects a seed importing infrastructure', async () => {
      const messages = await lint(
        eslint,
        'src/database/seeds/sample.ts',
        `import { TypeormDatabaseHealthAdapter } from '../../${ADAPTER.slice('src/'.length)}';\nexport const x = TypeormDatabaseHealthAdapter;\n`,
      );
      expect(ruleIds(messages)).toContain('boundaries/dependencies');
    });

    it('allows application importing its own domain', async () => {
      const messages = await lint(
        eslint,
        'src/modules/health/application/sample.ts',
        `import { DATABASE_HEALTH } from '../domain/database-health.port.js';\nexport const x = DATABASE_HEALTH;\n`,
      );
      expect(messages).toEqual([]);
    });

    it('allows the module wiring file to import every layer of its module', async () => {
      const messages = await lint(
        eslint,
        'src/modules/health/sample.module.ts',
        `import { TypeormDatabaseHealthAdapter } from './infrastructure/typeorm-database-health.adapter.js';\nexport const x = TypeormDatabaseHealthAdapter;\n`,
      );
      expect(messages).toEqual([]);
    });
  },
);
