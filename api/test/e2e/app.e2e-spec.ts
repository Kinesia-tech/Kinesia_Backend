import type { INestApplication } from '@nestjs/common';
import request, { type Response } from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GENERAL_RATE_LIMIT } from '../../src/app.module.js';
import {
  DATABASE_HEALTH,
  type DatabaseHealthPort,
} from '../../src/modules/health/domain/database-health.port.js';
import type { ErrorResponseBody } from '../../src/shared/presentation/all-exceptions.filter.js';
import { createTestApp } from './test-app.js';

/** supertest types `body` as any; error responses always have this shape. */
const errorOf = (response: Response): ErrorResponseBody =>
  response.body as ErrorResponseBody;

const ERROR_KEYS = [
  'code',
  'details',
  'message',
  'path',
  'statusCode',
  'timestamp',
];

describe('API foundation (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/v1/health', () => {
    it('checks the real database and answers ok', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/health')
        .expect(200);
      expect(response.body).toEqual({ status: 'ok', database: 'up' });
    });

    it('sends security headers from helmet', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/health');
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });

  describe('validation and error format', () => {
    it('rejects an unknown field with 400 VALIDATION_ERROR', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/probe')
        .send({ name: 'Ana', role: 'ADMIN' })
        .expect(400);

      expect(Object.keys(errorOf(response)).sort()).toEqual(ERROR_KEYS);
      expect(errorOf(response)).toMatchObject({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Los datos enviados no son válidos.',
        details: [
          { field: 'role', messages: ['Este campo no está permitido.'] },
        ],
        path: '/api/v1/probe',
      });
    });

    it('rejects a wrong type with field details', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/probe')
        .send({ name: 42 })
        .expect(400);
      expect(errorOf(response).details).toEqual([
        { field: 'name', messages: [expect.any(String)] },
      ]);
    });

    it('accepts a valid body', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/probe')
        .send({ name: 'Ana' })
        .expect(201, { name: 'Ana' });
    });

    it('rejects malformed JSON with the common format', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/probe')
        .set('Content-Type', 'application/json')
        .send('{"name":')
        .expect(400);
      expect(Object.keys(errorOf(response)).sort()).toEqual(ERROR_KEYS);
      expect(errorOf(response).code).toBe('BAD_REQUEST');
    });

    it('answers an unknown route with 404 NOT_FOUND', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/nope?token=x')
        .expect(404);
      expect(errorOf(response)).toMatchObject({
        statusCode: 404,
        code: 'NOT_FOUND',
        path: '/api/v1/nope',
      });
    });

    it('caps pageSize at 100', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/probe?page=2&pageSize=100')
        .expect(200, { page: 2, pageSize: 100 });
      const response = await request(app.getHttpServer())
        .get('/api/v1/probe?pageSize=101')
        .expect(400);
      expect(errorOf(response).details).toEqual([
        expect.objectContaining({ field: 'pageSize' }),
      ]);
    });
  });

  describe('CORS', () => {
    it('allows a configured origin with credentials', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Origin', 'http://localhost:5173');
      expect(response.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
      expect(response.headers['access-control-allow-credentials']).toBe('true');
    });

    it('does not allow other origins', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Origin', 'https://evil.example.com');
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('Swagger', () => {
    it('documents the API under /api/docs', async () => {
      await request(app.getHttpServer()).get('/api/docs').expect(200);
      const response = await request(app.getHttpServer())
        .get('/api/docs-json')
        .expect(200);
      const document = response.body as { paths: Record<string, unknown> };
      expect(Object.keys(document.paths)).toContain('/api/v1/health');
    });
  });
});

describe('rate limiting (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it(`answers 429 TOO_MANY_REQUESTS after ${GENERAL_RATE_LIMIT.limit} requests in a minute`, async () => {
    const server = app.getHttpServer();
    for (let i = 0; i < GENERAL_RATE_LIMIT.limit; i++) {
      await request(server).get('/api/v1/probe').expect(200);
    }
    const response = await request(server).get('/api/v1/probe').expect(429);
    expect(errorOf(response)).toMatchObject({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
    });
  });

  it('never limits the health check', async () => {
    const server = app.getHttpServer();
    for (let i = 0; i <= GENERAL_RATE_LIMIT.limit; i++) {
      await request(server).get('/api/v1/health').expect(200);
    }
  });
});

describe('GET /api/v1/health without a database (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp((builder) =>
      builder.overrideProvider(DATABASE_HEALTH).useValue({
        isReachable: () => Promise.resolve(false),
      } satisfies DatabaseHealthPort),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers 503 SERVICE_UNAVAILABLE with the common format', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(503);
    expect(Object.keys(errorOf(response)).sort()).toEqual(ERROR_KEYS);
    expect(errorOf(response)).toMatchObject({
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
      details: { database: 'down' },
      path: '/api/v1/health',
    });
  });
});
