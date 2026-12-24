// Cross-platform wrapper: npm run migration:generate -- <MigrationName>
import { spawnSync } from 'node:child_process';

const name = process.argv[2];
if (!name || !/^[A-Z][A-Za-z0-9]+$/.test(name)) {
  console.error(
    'Usage: npm run migration:generate -- <MigrationName> (PascalCase)',
  );
  process.exit(1);
}

const result = spawnSync(
  'npx',
  [
    'typeorm',
    '-d',
    'dist/database/data-source.js',
    'migration:generate',
    `src/database/migrations/${name}`,
    '--pretty',
  ],
  { stdio: 'inherit', shell: process.platform === 'win32' },
);
process.exit(result.status ?? 1);
