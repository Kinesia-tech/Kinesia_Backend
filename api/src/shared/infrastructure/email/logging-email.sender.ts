import { Logger } from '@nestjs/common';
import type {
  EmailMessage,
  EmailSender,
} from '../../domain/email-sender.port.js';
import type { EmailTransport } from './email-transport.js';

export class LoggingEmailSender implements EmailSender {
  private readonly logger = new Logger(LoggingEmailSender.name);

  constructor(private readonly transport: EmailTransport) {}

  async send(message: EmailMessage): Promise<boolean> {
    try {
      await this.transport.deliver(message);
      return true;
    } catch (error) {
      // Provider messages can quote the address or the content, so only the kind is logged.
      const { name, code } = (error ?? {}) as {
        name?: string;
        code?: unknown;
      };
      const kind = typeof code === 'string' ? code : (name ?? 'unknown');
      this.logger.error(`Email not sent: ${kind}`);
      return false;
    }
  }
}
