import type { EmailMessage } from '../../domain/email-sender.port.js';
import type { EmailTransport } from './email-transport.js';

/** Development only: the one place allowed to write a link with its token. Rejected in production. */
export class ConsoleEmailTransport implements EmailTransport {
  constructor(
    private readonly write: (text: string) => void = (text) =>
      console.log(text),
  ) {}

  deliver(message: EmailMessage): Promise<void> {
    this.write(
      `--- email to ${message.to} ---\n${message.subject}\n\n${message.text}\n---`,
    );
    return Promise.resolve();
  }
}
