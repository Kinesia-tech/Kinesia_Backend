import type { EmailMessage } from '../../domain/email-sender.port.js';

export const EMAIL_TRANSPORT = Symbol('EMAIL_TRANSPORT');

/** One provider. Rejects when the email is not accepted; LoggingEmailSender handles that. */
export interface EmailTransport {
  deliver(message: EmailMessage): Promise<void>;
}

export const EMAIL_TIMEOUT_MS = 10_000;
