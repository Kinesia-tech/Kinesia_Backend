import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { buildDatabaseOptions } from './database-options.js';

// Entry point for the TypeORM CLI only (migration:generate, run, revert). It runs from dist/.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const url = process.env.DATABASE_MIGRATION_URL;
const ssl = process.env.DATABASE_SSL;

if (!url) {
  throw new Error('DATABASE_MIGRATION_URL is required to run migrations');
}
if (ssl !== 'true' && ssl !== 'false') {
  throw new Error('DATABASE_SSL must be "true" or "false"');
}

export default new DataSource({
  ...buildDatabaseOptions({ url, ssl: ssl === 'true' }),
  entities: [
    `${import.meta.dirname}/../modules/*/infrastructure/**/*.orm-entity.js`,
  ],
  migrations: [`${import.meta.dirname}/migrations/*.js`],
});
