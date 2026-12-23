import { describe, expect, it } from 'vitest';
import {
  EnvironmentValidationError,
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
  ])('fails when %s is %s', (name, value) => {
    expect(problemsOf({ ...valid, [name]: value })).toContain(
      `${name} is invalid`,
    );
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
