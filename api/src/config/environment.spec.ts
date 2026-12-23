import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  EnvironmentValidationError,
  EXAMPLE_JWT_ACCESS_SECRET,
  NodeEnvironment,
  parseCorsOrigins,
  validateEnvironment,
} from './environment.js';

const valid = {
  NODE_ENV: 'development',
  PORT: '3000',
  DATABASE_URL: 'postgresql://user:secret@localhost:5432/db',
  DATABASE_SSL: 'false',
  CORS_ORIGINS: 'http://localhost:5173',
  SWAGGER_ENABLED: 'true',
  JWT_ACCESS_SECRET: 'a-private-secret-with-more-than-32-characters',
  FRONTEND_URL: 'http://localhost:5173',
  COOKIE_SAME_SITE: 'lax',
  COOKIE_SECURE: 'false',
  EMAIL_PROVIDER: 'console',
  STORAGE_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com',
  STORAGE_REGION: 'us-west-004',
  STORAGE_BUCKET_NAME: 'kinesia',
  STORAGE_ACCESS_KEY_ID: 'id',
  STORAGE_SECRET_ACCESS_KEY: 'secret',
};
const production = {
  ...valid,
  NODE_ENV: 'production',
  COOKIE_SECURE: 'true',
  EMAIL_PROVIDER: 'resend',
  EMAIL_FROM: 'kinesia@example.com',
  RESEND_API_KEY: 'key',
};

function problemsOf(config: Record<string, unknown>): string[] {
  try {
    validateEnvironment(config);
  } catch (error) {
    if (error instanceof EnvironmentValidationError) return error.problems;
    throw error;
  }
  return [];
}

describe('validateEnvironment', () => {
  it('parses a valid environment into typed values', () => {
    const env = validateEnvironment(valid);
    expect(env.NODE_ENV).toBe(NodeEnvironment.Development);
    expect(env.PORT).toBe(3000);
    expect(env.DATABASE_SSL).toBe(false);
    expect(env.SWAGGER_ENABLED).toBe(true);
  });

  it.each(Object.keys(valid))('fails when %s is missing', (name) => {
    const config: Record<string, unknown> = { ...valid };
    delete config[name];
    expect(problemsOf(config)).toContain(`${name} is required`);
  });

  it('treats an empty value as missing', () => {
    expect(problemsOf({ ...valid, DATABASE_URL: '' })).toContain(
      'DATABASE_URL is required',
    );
  });

  it.each([
    ['NODE_ENV', 'staging'],
    ['PORT', 'abc'],
    ['PORT', '70000'],
    ['DATABASE_SSL', 'yes'],
    ['SWAGGER_ENABLED', '1'],
    ['JWT_ACCESS_SECRET', 'short'],
    ['FRONTEND_URL', 'localhost'],
    ['COOKIE_SAME_SITE', 'strict'],
    ['EMAIL_PROVIDER', 'gmail'],
  ])('fails when %s is %s', (name, value) => {
    expect(problemsOf({ ...valid, [name]: value })).toContain(
      `${name} is invalid`,
    );
  });

  it('accepts a complete production environment', () => {
    expect(problemsOf(production)).toEqual([]);
  });

  it.each([
    [{ JWT_ACCESS_SECRET: EXAMPLE_JWT_ACCESS_SECRET }, 'JWT_ACCESS_SECRET'],
    [{ EMAIL_PROVIDER: 'console' }, 'EMAIL_PROVIDER'],
    [{ COOKIE_SECURE: 'false' }, 'COOKIE_SECURE'],
    [{ STORAGE_BUCKET_NAME: 'replace-me' }, 'STORAGE_BUCKET_NAME'],
    [{ STORAGE_ENDPOINT: 'http://localhost:9000' }, 'STORAGE_ENDPOINT'],
  ])('refuses %j in production only', (change, name) => {
    expect(problemsOf({ ...production, ...change })).toEqual([
      expect.stringContaining(name),
    ]);
    expect(problemsOf({ ...valid, ...change })).toEqual([]);
  });

  it('knows the secret published in .env.example', () => {
    const example = readFileSync(
      new URL('../../.env.example', import.meta.url),
      'utf8',
    );
    expect(example).toContain(`JWT_ACCESS_SECRET=${EXAMPLE_JWT_ACCESS_SECRET}`);
  });

  it('needs the variables of the chosen email provider', () => {
    expect(problemsOf({ ...valid, EMAIL_PROVIDER: 'smtp' })).toHaveLength(6);
    expect(
      problemsOf({ ...valid, EMAIL_PROVIDER: 'resend', EMAIL_FROM: 'a@b.co' }),
    ).toEqual(['RESEND_API_KEY is required when EMAIL_PROVIDER is resend']);
  });

  it.each([
    [
      { STORAGE_ENDPOINT: 's3.us-west-004.backblazeb2.com' },
      'STORAGE_ENDPOINT',
    ],
    [
      { STORAGE_ENDPOINT: `${valid.STORAGE_ENDPOINT}/bucket` },
      'STORAGE_ENDPOINT',
    ],
    [{ STORAGE_REGION: 'us-east-005' }, 'STORAGE_REGION'],
  ])('detects a storage mistake in %j', (change, name) => {
    expect(problemsOf({ ...valid, ...change })).toEqual([
      expect.stringContaining(name),
    ]);
  });

  it('needs a secure cookie for SameSite=None', () => {
    expect(problemsOf({ ...valid, COOKIE_SAME_SITE: 'none' })).toHaveLength(1);
    expect(
      problemsOf({ ...valid, COOKIE_SAME_SITE: 'none', COOKIE_SECURE: 'true' }),
    ).toEqual([]);
  });

  it('rejects a frontend URL with a trailing slash', () => {
    expect(
      problemsOf({ ...valid, FRONTEND_URL: 'http://localhost:5173/' }),
    ).toHaveLength(1);
  });

  it('never echoes values in its messages, since they may be secrets', () => {
    const problems = problemsOf({ ...valid, PORT: 'secret-value' });
    expect(problems.join(' ')).not.toContain('secret-value');
  });
});

describe('parseCorsOrigins', () => {
  it('splits and trims exact origins', () => {
    expect(
      parseCorsOrigins(' http://localhost:5173 , https://app.example.com'),
    ).toEqual(['http://localhost:5173', 'https://app.example.com']);
  });

  it.each([
    ['*'],
    ['https://*.example.com'],
    ['https://app.example.com/'],
    ['https://app.example.com/path'],
    ['not a url'],
    [' , '],
  ])('rejects %j', (value) => {
    expect(() => parseCorsOrigins(value)).toThrow(EnvironmentValidationError);
  });
});
