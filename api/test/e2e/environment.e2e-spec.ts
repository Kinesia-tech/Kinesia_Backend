import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

async function bootAppModule(): Promise<void> {
  // A fresh import evaluates ConfigModule.forRoot again with the current environment.
  vi.resetModules();
  const { AppModule } = await import('../../src/app.module.js');
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  await moduleRef.close();
}

describe('startup environment check (e2e)', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('boots with a complete environment', async () => {
    await expect(bootAppModule()).resolves.toBeUndefined();
  });

  it.each(['DATABASE_URL', 'CORS_ORIGINS', 'PORT'])(
    'refuses to start when %s is missing',
    async (name) => {
      delete process.env[name];
      await expect(bootAppModule()).rejects.toThrow(`${name} is required`);
    },
  );

  it('refuses to start with a wildcard CORS origin', async () => {
    process.env.CORS_ORIGINS = '*';
    await expect(bootAppModule()).rejects.toThrow('wildcards');
  });
});
