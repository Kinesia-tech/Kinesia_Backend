import type { DataSourceOptions } from 'typeorm';

export interface DatabaseConnectionSettings {
  url: string;
  ssl: boolean;
}

/** Options shared by the application and the migration CLI. Schema changes only come from migrations. */
export function buildDatabaseOptions(
  settings: DatabaseConnectionSettings,
): DataSourceOptions {
  return {
    type: 'postgres',
    url: settings.url,
    ssl: settings.ssl ? { rejectUnauthorized: true } : false,
    // gen_random_uuid() is built into PostgreSQL 13+, so no extension is needed.
    uuidExtension: 'pgcrypto',
    installExtensions: false,
    synchronize: false,
    migrationsRun: false,
    migrationsTableName: 'typeorm_migrations',
  };
}
