import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EXAMPLE_ADMIN_PASSWORD,
  parseAdminSeedEnvironment,
} from './admin-seed-environment.js';
import { NodeEnvironment } from './environment.js';

const valid = {
  nodeEnv: NodeEnvironment.Production,
  email: 'admin@example.com',
  password: 'a-private-password',
};

describe('parseAdminSeedEnvironment', () => {
  it('accepts valid values', () => {
    expect(parseAdminSeedEnvironment(valid)).toEqual({
      email: valid.email,
      password: valid.password,
    });
  });

  it.each([
    [{ email: undefined }, 'ADMIN_EMAIL is required'],
    [{ email: 'admin' }, 'ADMIN_EMAIL is invalid'],
    [{ password: undefined }, 'ADMIN_PASSWORD is required'],
    [{ password: 'short' }, 'ADMIN_PASSWORD must have at least 8 characters'],
  ])('rejects %j', (change, problem) => {
    expect(() => parseAdminSeedEnvironment({ ...valid, ...change })).toThrow(
      problem,
    );
  });

  it('rejects the example password only in production', () => {
    const example = { ...valid, password: EXAMPLE_ADMIN_PASSWORD };
    expect(() => parseAdminSeedEnvironment(example)).toThrow('example value');
    expect(() =>
      parseAdminSeedEnvironment({
        ...example,
        nodeEnv: NodeEnvironment.Development,
      }),
    ).not.toThrow();
  });

  it('knows the password published in .env.example', () => {
    const example = readFileSync(
      new URL('../../.env.example', import.meta.url),
      'utf8',
    );
    expect(example).toContain(`ADMIN_PASSWORD=${EXAMPLE_ADMIN_PASSWORD}`);
  });
});
