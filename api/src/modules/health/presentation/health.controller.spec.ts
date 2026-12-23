import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { CheckHealthUseCase } from '../application/check-health.use-case.js';
import {
  DATABASE_HEALTH,
  type DatabaseHealthPort,
} from '../domain/database-health.port.js';
import { ApiException } from '../../../shared/presentation/api-exception.js';
import { HealthController } from './health.controller.js';

// Proves Vitest emits decorator metadata: the controller receives the use case by its
// constructor type, and the use case receives the port through a Symbol token (INSTRUCTIONS §3).
async function createController(reachable: boolean): Promise<HealthController> {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [
      {
        provide: DATABASE_HEALTH,
        useValue: {
          isReachable: () => Promise.resolve(reachable),
        } satisfies DatabaseHealthPort,
      },
      {
        provide: CheckHealthUseCase,
        useFactory: (database: DatabaseHealthPort) =>
          new CheckHealthUseCase(database),
        inject: [DATABASE_HEALTH],
      },
    ],
  }).compile();
  return moduleRef.get(HealthController);
}

describe('HealthController (dependency injection in Vitest)', () => {
  it('receives the injected use case and answers ok', async () => {
    const controller = await createController(true);
    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      database: 'up',
    });
  });

  it('throws SERVICE_UNAVAILABLE when the database is down', async () => {
    const controller = await createController(false);
    const error = await controller.check().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiException);
    expect(error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      details: { database: 'down' },
    });
    expect((error as ApiException).getStatus()).toBe(503);
  });
});
