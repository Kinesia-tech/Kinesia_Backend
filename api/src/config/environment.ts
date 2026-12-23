import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum NodeEnvironment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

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
  return environment;
}
