/// <reference types="vite/client" />
import {
  DataSource,
  type EntityTarget,
  type MigrationInterface,
} from 'typeorm';
import { buildDatabaseOptions } from '../../src/database/database-options.js';

type Exports<T> = Record<string, Record<string, T>>;
const collect = <T>(modules: Exports<T>): T[] =>
  Object.values(modules).flatMap((module) =>
    Object.values(module).filter((value) => typeof value === 'function'),
  );

/** Found by path, like the CLI data source, so a new entity or migration is never forgotten. */
const entities = collect(
  import.meta.glob('../../src/modules/*/infrastructure/*.orm-entity.ts', {
    eager: true,
  }) as Exports<new () => object>,
) satisfies EntityTarget<object>[];
const migrations = collect(
  import.meta.glob('../../src/database/migrations/*.ts', {
    eager: true,
  }) as Exports<new () => MigrationInterface>,
);

export async function connectToEmptyDatabase(): Promise<DataSource> {
  const url = process.env.DATABASE_URL;
  // These tests drop everything, so they only accept a database meant for it.
  if (!url || !new URL(url).pathname.endsWith('_test')) {
    throw new Error(
      'Integration tests need a database whose name ends in _test',
    );
  }
  const dataSource = new DataSource({
    ...buildDatabaseOptions({ url, ssl: false }),
    entities,
    migrations,
  });
  await dataSource.initialize();
  await dropEverything(dataSource);
  return dataSource;
}

export async function connectToMigratedDatabase(): Promise<DataSource> {
  const dataSource = await connectToEmptyDatabase();
  await dataSource.runMigrations();
  return dataSource;
}

export async function disconnect(dataSource: DataSource): Promise<void> {
  await dropEverything(dataSource);
  await dataSource.destroy();
}

async function dropEverything(dataSource: DataSource): Promise<void> {
  await dataSource.query('DROP SCHEMA public CASCADE');
  await dataSource.query('CREATE SCHEMA public');
}
