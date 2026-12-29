import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EXAMPLE_ADMIN_PASSWORD,
  parseAdminSeedEnvironment,
  PUBLISHED_ADMIN_PASSWORDS,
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

  it.each(PUBLISHED_ADMIN_PASSWORDS)(
    'rejects the published password %s only in production',
    (password) => {
      const published = { ...valid, password };
      expect(() => parseAdminSeedEnvironment(published)).toThrow(
        'example value',
      );
      expect(() =>
        parseAdminSeedEnvironment({
          ...published,
          nodeEnv: NodeEnvironment.Development,
        }),
      ).not.toThrow();
    },
  );

  it.each([
    ['../../.env.example', `ADMIN_PASSWORD=${EXAMPLE_ADMIN_PASSWORD}\n`],
    ['../../README.md', `\`${EXAMPLE_ADMIN_PASSWORD}\``],
  ])('knows the password published in %s', (file, text) => {
    const content = readFileSync(new URL(file, import.meta.url), 'utf8');
    expect(content.replaceAll('\r\n', '\n')).toContain(text);
  });
});
