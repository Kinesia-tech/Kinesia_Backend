import type { DataSource } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { TypeormDatabaseHealthAdapter } from './typeorm-database-health.adapter.js';

const fakeDataSource = (overrides: Partial<DataSource>): DataSource =>
  ({ isInitialized: true, ...overrides }) as DataSource;

describe('TypeormDatabaseHealthAdapter', () => {
  it('is unreachable when the connection was never initialized', async () => {
    const adapter = new TypeormDatabaseHealthAdapter(
      fakeDataSource({ isInitialized: false }),
    );
    await expect(adapter.isReachable()).resolves.toBe(false);
  });

  it('is unreachable when the query fails', async () => {
    const adapter = new TypeormDatabaseHealthAdapter(
      fakeDataSource({
        query: () => Promise.reject(new Error('connection refused')),
      }),
    );
    await expect(adapter.isReachable()).resolves.toBe(false);
  });

  it('gives up when the database does not answer in time', async () => {
    const adapter = new TypeormDatabaseHealthAdapter(
      fakeDataSource({ query: () => new Promise(() => undefined) }),
      20,
    );
    await expect(adapter.isReachable()).resolves.toBe(false);
  });
});
