import { type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { DataSource } from 'typeorm';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { SEEDS } from '../../src/database/seeds/seeds.js';
import {
  PASSWORD_HASHER,
  type PasswordHasher,
} from '../../src/shared/domain/password-hasher.port.js';
import { connectToMigratedDatabase, disconnect } from './test-database.js';

const EMAIL = 'Admin@Example.com';
const PASSWORD = 'first-private-password';

describe('seeds', () => {
  let dataSource: DataSource;
  let app: INestApplicationContext;
  let lines: string[] = [];
  const log = (line: string) => lines.push(line);

  beforeAll(async () => {
    dataSource = await connectToMigratedDatabase();
    app = await NestFactory.createApplicationContext(AppModule, {
      logger: false,
    });
  });

  afterEach(() => {
    lines = [];
    vi.unstubAllEnvs();
  });

  afterAll(async () => {
    await app.close();
    await disconnect(dataSource);
  });

  it('admin: running twice keeps one account and its first password', async () => {
    vi.stubEnv('ADMIN_EMAIL', EMAIL);
    vi.stubEnv('ADMIN_PASSWORD', PASSWORD);
    await SEEDS.admin(app, log);
    vi.stubEnv('ADMIN_PASSWORD', 'second-private-password');
    await SEEDS.admin(app, log);

    const rows: Record<string, string>[] = await dataSource.query(
      'SELECT email, password_hash, platform_role FROM users',
    );
    expect(rows).toEqual([
      expect.objectContaining({
        email: 'admin@example.com',
        platform_role: 'ADMIN',
      }),
    ]);
    const hasher = app.get<PasswordHasher>(PASSWORD_HASHER);
    await expect(
      hasher.verify(rows[0]?.password_hash ?? '', PASSWORD),
    ).resolves.toBe(true);

    expect(lines).toEqual([
      expect.stringMatching(/^admin: created KIN-/),
      expect.stringMatching(/already exists, nothing changed$/),
    ]);
    expect(lines.join().toLowerCase()).not.toMatch(/password|example\.com/);
  });

  it('legal: running twice keeps one row per document, untouched', async () => {
    const read = (): Promise<{ type: string; body: string }[]> =>
      dataSource.query('SELECT * FROM legal_documents ORDER BY type');
    await SEEDS.legal(app, log);
    const first = await read();
    await SEEDS.legal(app, log);

    expect(first.map((row) => row.type)).toEqual([
      'TERMS_AND_PRIVACY',
      'CAMERA',
    ]);
    expect(first[0]?.body).toContain('[correo de contacto]');
    expect(await read()).toEqual(first);
    expect(lines.filter((line) => line.includes('unchanged'))).toHaveLength(2);
  });
});
