import type { EmailMessage } from '../../domain/email-sender.port.js';
import { EMAIL_TIMEOUT_MS, type EmailTransport } from './email-transport.js';

const RESEND_URL = 'https://api.resend.com/emails';

export class ResendEmailTransport implements EmailTransport {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly httpFetch: typeof fetch = fetch,
  ) {}

  async deliver(message: EmailMessage): Promise<void> {
    const response = await this.httpFetch(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: this.from, ...message }),
      signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
    });
    if (!response.ok) {
      // The body is left out: it may repeat the recipient.
      throw new Error(`Resend answered ${response.status}`);
    }
  }
}
