import { existsSync } from 'node:fs';
import {
  EnvironmentValidationError,
  parseCorsOrigins,
} from '../config/environment.js';
import {
  EXAMPLE_STORAGE_VALUE,
  findStorageProblems,
  readStorageSettings,
  STORAGE_VARIABLES,
  type StorageSettings,
} from '../config/storage-settings.js';

export function loadStorageEnvironment(): {
  settings: StorageSettings;
  origins: string[];
} {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const missing = STORAGE_VARIABLES.filter((name) => {
    const value = process.env[name];
    return !value || value === EXAMPLE_STORAGE_VALUE;
  });
  if (missing.length > 0) {
    throw new EnvironmentValidationError(
      missing.map((name) => `${name} is required`),
    );
  }
  const settings = readStorageSettings((name) => process.env[name] ?? '');
  const problems = findStorageProblems(settings);
  if (problems.length > 0) throw new EnvironmentValidationError(problems);
  return {
    settings,
    origins: parseCorsOrigins(process.env.CORS_ORIGINS ?? ''),
  };
}
