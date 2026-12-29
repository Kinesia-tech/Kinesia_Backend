import { isEmail } from 'class-validator';
import { EnvironmentValidationError, NodeEnvironment } from './environment.js';

/** Value of .env.example and README.md: good enough for a local database, never for production. */
export const EXAMPLE_ADMIN_PASSWORD = 'KinesiaLocal2026';
/** Every password ever published in the repository. The git history keeps the old ones. */
export const PUBLISHED_ADMIN_PASSWORDS: readonly string[] = [
  EXAMPLE_ADMIN_PASSWORD,
  'change-this-password',
];
const MIN_PASSWORD_LENGTH = 8;

export interface AdminSeedEnvironment {
  email: string;
  password: string;
}

/** Checked by the admin seed, not at startup: the API itself does not use these variables (DEC-39). */
export function parseAdminSeedEnvironment(config: {
  nodeEnv: NodeEnvironment;
  email: string | undefined;
  password: string | undefined;
}): AdminSeedEnvironment {
  const { email = '', password = '' } = config;
  const problems: string[] = [];

  if (!email) problems.push('ADMIN_EMAIL is required');
  else if (!isEmail(email.trim())) problems.push('ADMIN_EMAIL is invalid');

  if (!password) problems.push('ADMIN_PASSWORD is required');
  else if (password.length < MIN_PASSWORD_LENGTH) {
    problems.push(
      `ADMIN_PASSWORD must have at least ${MIN_PASSWORD_LENGTH} characters`,
    );
  } else if (
    config.nodeEnv === NodeEnvironment.Production &&
    PUBLISHED_ADMIN_PASSWORDS.includes(password)
  ) {
    problems.push('ADMIN_PASSWORD must not be the example value in production');
  }

  if (problems.length > 0) throw new EnvironmentValidationError(problems);
  return { email, password };
}
