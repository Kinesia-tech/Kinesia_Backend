import { createTransport, type Transporter } from 'nodemailer';
import type { EmailMessage } from '../../domain/email-sender.port.js';
import { EMAIL_TIMEOUT_MS, type EmailTransport } from './email-transport.js';

export interface SmtpSettings {
  host: string;
  port: number;
  user: string;
  password: string;
}

export function createSmtpTransporter(settings: SmtpSettings): Transporter {
  return createTransport({
    host: settings.host,
    port: settings.port,
    // 465 starts with TLS; the other ports must upgrade before the credentials are sent.
    secure: settings.port === 465,
    requireTLS: settings.port !== 465,
    auth: { user: settings.user, pass: settings.password },
    connectionTimeout: EMAIL_TIMEOUT_MS,
    greetingTimeout: EMAIL_TIMEOUT_MS,
    socketTimeout: EMAIL_TIMEOUT_MS,
  });
}

export class SmtpEmailTransport implements EmailTransport {
  constructor(
    private readonly transporter: Pick<Transporter, 'sendMail'>,
    private readonly from: string,
  ) {}

  async deliver(message: EmailMessage): Promise<void> {
    await this.transporter.sendMail({ from: this.from, ...message });
  }
}
