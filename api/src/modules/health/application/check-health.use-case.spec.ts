import { describe, expect, it } from 'vitest';
import type { DatabaseHealthPort } from '../domain/database-health.port.js';
import { CheckHealthUseCase } from './check-health.use-case.js';

const database = (reachable: boolean): DatabaseHealthPort => ({
  isReachable: () => Promise.resolve(reachable),
});

describe('CheckHealthUseCase', () => {
  it('reports healthy when the database answers', async () => {
    await expect(
      new CheckHealthUseCase(database(true)).execute(),
    ).resolves.toEqual({
      healthy: true,
      database: 'up',
    });
  });

  it('reports unhealthy when the database does not answer', async () => {
    await expect(
      new CheckHealthUseCase(database(false)).execute(),
    ).resolves.toEqual({
      healthy: false,
      database: 'down',
    });
  });
});
