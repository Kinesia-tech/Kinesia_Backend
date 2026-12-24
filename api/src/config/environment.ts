import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';
import {
  EXAMPLE_STORAGE_VALUE,
  findStorageProblems,
  readStorageSettings,
  STORAGE_VARIABLES,
} from './storage-settings.js';

export enum NodeEnvironment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/** Value of .env.example: rejected in production. */
export const EXAMPLE_JWT_ACCESS_SECRET =
  'change-this-secret-use-32-random-characters';

const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};

const toInteger = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;

export class EnvironmentVariables {
  @IsEnum(NodeEnvironment)
  NODE_ENV: NodeEnvironment;

  @Transform(toInteger)
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT: number;

  @IsString()
  @IsNotEmpty()
  DATABASE_URL: string;

  @Transform(toBoolean)
  @IsBoolean()
  DATABASE_SSL: boolean;

  @IsString()
  @IsNotEmpty()
  CORS_ORIGINS: string;

  @Transform(toBoolean)
  @IsBoolean()
  SWAGGER_ENABLED: boolean;

  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET: string;

  @IsString()
  @IsNotEmpty()
  FRONTEND_URL: string;

  @IsIn(['lax', 'none'])
  COOKIE_SAME_SITE: 'lax' | 'none';

  @Transform(toBoolean)
  @IsBoolean()
  COOKIE_SECURE: boolean;

  @IsIn(['console', 'smtp', 'resend'])
  EMAIL_PROVIDER: 'console' | 'smtp' | 'resend';

  @IsString()
  @IsNotEmpty()
  STORAGE_ENDPOINT: string;

  @IsString()
  @IsNotEmpty()
  STORAGE_REGION: string;

  @IsString()
  @IsNotEmpty()
  STORAGE_BUCKET_NAME: string;

  @IsString()
  @IsNotEmpty()
  STORAGE_ACCESS_KEY_ID: string;

  @IsString()
  @IsNotEmpty()
  STORAGE_SECRET_ACCESS_KEY: string;

  // Required only by some providers: see findConflicts.
  @IsOptional()
  @IsString()
  EMAIL_FROM?: string;

  @IsOptional()
  @IsString()
  SMTP_HOST?: string;

  @IsOptional()
  @IsString()
  SMTP_PORT?: string;

  @IsOptional()
  @IsString()
  SMTP_USER?: string;

  @IsOptional()
  @IsString()
  SMTP_PASSWORD?: string;

  @IsOptional()
  @IsString()
  RESEND_API_KEY?: string;
}

export class EnvironmentValidationError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid environment variables:\n- ${problems.join('\n- ')}`);
    this.name = 'EnvironmentValidationError';
  }
}

/**
 * Parses CORS_ORIGINS into exact origins. Wildcards and trailing slashes are rejected
 * because the browser compares origins literally and the session cookie needs credentials.
 */
export function parseCorsOrigins(value: string): string[] {
  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.length === 0) {
    throw new EnvironmentValidationError([
      'CORS_ORIGINS must contain at least one origin',
    ]);
  }

  const problems: string[] = [];
  for (const origin of origins) {
    if (origin.includes('*')) {
      problems.push(`CORS_ORIGINS must not contain wildcards: "${origin}"`);
      continue;
    }
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      problems.push(`CORS_ORIGINS contains an invalid URL: "${origin}"`);
      continue;
    }
    if (parsed.origin !== origin) {
      problems.push(
        `CORS_ORIGINS entries must be bare origins without a path or trailing slash: "${origin}"`,
      );
    }
  }

  if (problems.length > 0) {
    throw new EnvironmentValidationError(problems);
  }
  return origins;
}

const PROVIDER_VARIABLES = {
  console: [],
  smtp: ['EMAIL_FROM', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD'],
  resend: ['EMAIL_FROM', 'RESEND_API_KEY'],
} as const;

/** Rules that involve more than one variable. */
function findConflicts(env: EnvironmentVariables): string[] {
  const problems: string[] = [];
  for (const name of PROVIDER_VARIABLES[env.EMAIL_PROVIDER]) {
    if (!env[name]) {
      problems.push(
        `${name} is required when EMAIL_PROVIDER is ${env.EMAIL_PROVIDER}`,
      );
    }
  }
  if (env.EMAIL_PROVIDER === 'smtp' && !/^\d{1,5}$/.test(env.SMTP_PORT ?? '')) {
    problems.push('SMTP_PORT is invalid');
  }
  problems.push(
    ...findStorageProblems(readStorageSettings((name) => env[name])),
  );
  if (!URL.canParse(env.FRONTEND_URL)) {
    problems.push('FRONTEND_URL is invalid');
  } else if (new URL(env.FRONTEND_URL).origin !== env.FRONTEND_URL) {
    problems.push('FRONTEND_URL must not have a path or trailing slash');
  }
  if (env.COOKIE_SAME_SITE === 'none' && !env.COOKIE_SECURE) {
    // Browsers discard the cookie otherwise.
    problems.push('COOKIE_SECURE must be true when COOKIE_SAME_SITE is none');
  }
  if (env.NODE_ENV === NodeEnvironment.Production) {
    if (env.JWT_ACCESS_SECRET === EXAMPLE_JWT_ACCESS_SECRET) {
      problems.push(
        'JWT_ACCESS_SECRET must not be the example value in production',
      );
    }
    for (const name of STORAGE_VARIABLES) {
      if (env[name] === EXAMPLE_STORAGE_VALUE) {
        problems.push(`${name} must not be the example value in production`);
      }
    }
    if (!env.STORAGE_ENDPOINT.startsWith('https://')) {
      problems.push('STORAGE_ENDPOINT must use https in production');
    }
    if (env.EMAIL_PROVIDER === 'console') {
      problems.push('EMAIL_PROVIDER must not be console in production');
    }
    if (!env.COOKIE_SECURE) {
      problems.push('COOKIE_SECURE must be true in production');
    }
  }
  return problems;
}

/** Used by ConfigModule: the application refuses to start when this throws. */
export function validateEnvironment(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const environment = plainToInstance(EnvironmentVariables, config);
  const errors = validateSync(environment, { skipMissingProperties: false });

  if (errors.length > 0) {
    throw new EnvironmentValidationError(
      errors.map((error) => {
        const received = config[error.property];
        return received === undefined || received === ''
          ? `${error.property} is required`
          : `${error.property} is invalid`;
      }),
    );
  }

  parseCorsOrigins(environment.CORS_ORIGINS);
  const conflicts = findConflicts(environment);
  if (conflicts.length > 0) throw new EnvironmentValidationError(conflicts);
  return environment;
}
