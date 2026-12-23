import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildDatabaseOptions } from '../../src/database/database-options.js';
import { TypeormDatabaseHealthAdapter } from '../../src/modules/health/infrastructure/typeorm-database-health.adapter.js';

function connect(): DataSource {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set for integration tests');
  return new DataSource(buildDatabaseOptions({ url, ssl: false }));
}

describe('TypeormDatabaseHealthAdapter against PostgreSQL', () => {
  const dataSource = connect();

  beforeAll(async () => {
    await dataSource.initialize();
  });

  afterAll(async () => {
    if (dataSource.isInitialized) await dataSource.destroy();
  });

  it('is reachable when PostgreSQL answers', async () => {
    await expect(
      new TypeormDatabaseHealthAdapter(dataSource).isReachable(),
    ).resolves.toBe(true);
  });

  it('is unreachable after the connection is closed', async () => {
    const closed = connect();
    await closed.initialize();
    await closed.destroy();
    await expect(
      new TypeormDatabaseHealthAdapter(closed).isReachable(),
    ).resolves.toBe(false);
  });
});
