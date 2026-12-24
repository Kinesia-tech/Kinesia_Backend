import { Logger } from '@nestjs/common';
import type { SentMessageInfo } from 'nodemailer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleEmailTransport } from './console-email.transport.js';
import { LoggingEmailSender } from './logging-email.sender.js';
import { ResendEmailTransport } from './resend-email.transport.js';
import {
  createSmtpTransporter,
  SmtpEmailTransport,
} from './smtp-email.transport.js';

const message = {
  to: 'ana@example.com',
  subject: 'Hola',
  text: 'https://app.example.com/reset-password?token=SECRET',
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ConsoleEmailTransport', () => {
  it('writes the link, so it can be opened in development', async () => {
    const write = vi.fn();
    await new ConsoleEmailTransport(write).deliver(message);
    expect(write).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(message.text),
    );
  });
});

describe('SmtpEmailTransport', () => {
  it('sends the message from the configured address', async () => {
    const sendMail = vi.fn(() => Promise.resolve({} as SentMessageInfo));
    await new SmtpEmailTransport({ sendMail }, 'kinesia@example.com').deliver(
      message,
    );
    expect(sendMail).toHaveBeenCalledExactlyOnceWith({
      from: 'kinesia@example.com',
      ...message,
    });
  });

  it.each([
    [465, true, false],
    [587, false, true],
  ])('always encrypts on port %i', (port, secure, requireTLS) => {
    const transporter = createSmtpTransporter({
      host: 'smtp.example.com',
      port,
      user: 'u',
      password: 'p',
    });
    expect(transporter.options).toMatchObject({ port, secure, requireTLS });
  });
});

describe('ResendEmailTransport', () => {
  it('calls the API with the key and the message', async () => {
    const httpFetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('{}', { status: 200 })),
    );
    await new ResendEmailTransport(
      'key',
      'kinesia@example.com',
      httpFetch,
    ).deliver(message);
    const [url, init] = httpFetch.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer key' });
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'kinesia@example.com',
      ...message,
    });
  });

  it('fails when the provider rejects the email', async () => {
    const httpFetch = () =>
      Promise.resolve(new Response('ana@example.com', { status: 422 }));
    await expect(
      new ResendEmailTransport('key', 'from', httpFetch).deliver(message),
    ).rejects.toThrow(/^Resend answered 422$/);
  });
});

describe('LoggingEmailSender', () => {
  it('reports success', async () => {
    const sender = new LoggingEmailSender({ deliver: () => Promise.resolve() });
    await expect(sender.send(message)).resolves.toBe(true);
  });

  it.each([
    [Object.assign(new Error(`550 ${message.to}`), { code: 'EENVELOPE' })],
    [new Error(`could not send ${message.text}`)],
    [undefined],
  ])('does not reject, and logs without personal data (%#)', async (error) => {
    const log = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const sender = new LoggingEmailSender({
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- libraries may reject with anything
      deliver: () => Promise.reject(error),
    });
    await expect(sender.send(message)).resolves.toBe(false);
    expect(log).toHaveBeenCalledOnce();
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/ana@|SECRET/);
  });
});
