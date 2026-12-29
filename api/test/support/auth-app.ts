import { type INestApplication } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import type { DataSource } from 'typeorm';
import { SEEDS } from '../../src/database/seeds/seeds.js';
import { CLOCK } from '../../src/shared/domain/clock.port.js';
import type { EmailMessage } from '../../src/shared/domain/email-sender.port.js';
import { STORAGE_SETTINGS } from '../../src/shared/shared.module.js';
import { EMAIL_TRANSPORT } from '../../src/shared/infrastructure/email/email-transport.js';
import { startFakeS3 } from './fake-s3.js';
import { createTestApp } from '../e2e/test-app.js';
import {
  connectToMigratedDatabase,
  disconnect,
} from '../integration/test-database.js';

export const ORIGIN = 'http://localhost:5173';

export interface Reply {
  status: number;
  body: Record<string, unknown> & {
    accessToken?: string;
    code?: string;
    user?: { id: string };
  };
  text: string;
  headers: Headers;
  /** Value of the refresh cookie in this response. */
  refresh: string | undefined;
}

export interface CallOptions {
  body?: unknown;
  bearer?: string | undefined;
  refresh?: string | undefined;
  /** Null sends no Origin header. */
  origin?: string | null;
}

/** The application on a real port, with the legal texts, a movable clock and captured emails. */
export async function startAuthApp(options: { rateLimit?: boolean } = {}) {
  const database: DataSource = await connectToMigratedDatabase();
  const s3 = await startFakeS3();
  const clock = {
    offset: 0,
    now: () => new Date(Date.now() + clock.offset),
    set: (moment: string) => {
      clock.offset = new Date(moment).getTime() - Date.now();
    },
    advance: (ms: number) => {
      clock.offset += ms;
    },
    reset: () => {
      clock.offset = 0;
    },
  };
  const mail = {
    sent: [] as EmailMessage[],
    deliver: (message: EmailMessage): Promise<void> => {
      mail.sent.push(message);
      return Promise.resolve();
    },
  };
  const app: INestApplication = await createTestApp((builder) => {
    builder
      .overrideProvider(STORAGE_SETTINGS)
      .useValue(s3.settings)
      .overrideProvider(CLOCK)
      .useValue(clock)
      .overrideProvider(EMAIL_TRANSPORT)
      .useValue({ deliver: (message: EmailMessage) => mail.deliver(message) });
    if (!options.rateLimit) {
      const unlimited = {
        totalHits: 0,
        timeToExpire: 0,
        isBlocked: false,
        timeToBlockExpire: 0,
      };
      builder
        .overrideProvider(ThrottlerStorage)
        .useValue({ increment: () => Promise.resolve(unlimited) });
    }
    return builder;
  });
  await SEEDS.legal(app, () => undefined);
  await app.listen(0, '127.0.0.1');
  const base = `${await app.getUrl()}/api/v1`;

  async function call(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    { body, bearer, refresh, origin = ORIGIN }: CallOptions = {},
  ): Promise<Reply> {
    const headers = new Headers();
    if (body !== undefined) headers.set('Content-Type', 'application/json');
    if (bearer) headers.set('Authorization', `Bearer ${bearer}`);
    if (refresh) headers.set('Cookie', `kinesia_rt=${refresh}`);
    if (origin !== null) headers.set('Origin', origin);
    const response = await fetch(base + path, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: (text ? JSON.parse(text) : {}) as Reply['body'],
      text,
      headers: response.headers,
      refresh: /kinesia_rt=([^;]+)/.exec(
        response.headers.get('set-cookie') ?? '',
      )?.[1],
    };
  }

  return {
    app,
    database,
    clock,
    mail,
    get: (path: string, options?: CallOptions) => call('GET', path, options),
    post: (path: string, options?: CallOptions) => call('POST', path, options),
    put: (path: string, options?: CallOptions) => call('PUT', path, options),
    patch: (path: string, options?: CallOptions) =>
      call('PATCH', path, options),
    delete: (path: string, options?: CallOptions) =>
      call('DELETE', path, options),
    s3,
    query: <T>(sql: string, values: unknown[] = []): Promise<T[]> =>
      database.query(sql, values),
    stop: async () => {
      await app.close();
      await s3.stop();
      await disconnect(database);
    },
  };
}

export type AuthApp = Awaited<ReturnType<typeof startAuthApp>>;

export const tokenOf = (message: EmailMessage | string | undefined): string => {
  const text = typeof message === 'string' ? message : (message?.text ?? '');
  const token = /token=([\w-]+)/.exec(text)?.[1];
  if (!token) throw new Error('There is no link');
  return token;
};
