import type { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from './environment.js';

export type EmailSettings =
  | { provider: 'console' }
  | {
      provider: 'smtp';
      from: string;
      host: string;
      port: number;
      user: string;
      password: string;
    }
  | { provider: 'resend'; from: string; apiKey: string };

/** The validation already guarantees that the variables of the chosen provider are present. */
export function readEmailSettings(
  config: ConfigService<EnvironmentVariables, true>,
): EmailSettings {
  const read = (name: keyof EnvironmentVariables): string =>
    String(config.get(name, { infer: true }) ?? '');
  const from = read('EMAIL_FROM');
  switch (config.get('EMAIL_PROVIDER', { infer: true })) {
    case 'console':
      return { provider: 'console' };
    case 'smtp':
      return {
        provider: 'smtp',
        from,
        host: read('SMTP_HOST'),
        port: Number(read('SMTP_PORT')),
        user: read('SMTP_USER'),
        password: read('SMTP_PASSWORD'),
      };
    case 'resend':
      return { provider: 'resend', from, apiKey: read('RESEND_API_KEY') };
  }
}
