import {
  type ArgumentsHost,
  BadRequestException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AllExceptionsFilter,
  type ErrorResponseBody,
} from './all-exceptions.filter.js';
import { DomainError } from '../domain/domain-error.js';
import { ApiException } from './api-exception.js';

function run(exception: unknown, url = '/api/v1/things?token=abc') {
  const json = vi.fn<(body: ErrorResponseBody) => void>();
  const status = vi.fn<(code: number) => { json: typeof json }>(() => ({
    json,
  }));
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ method: 'GET', originalUrl: url, url }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;

  new AllExceptionsFilter().catch(exception, host);

  const [body] = json.mock.calls[0] ?? [];
  const [statusCode] = status.mock.calls[0] ?? [];
  if (body === undefined || statusCode === undefined) {
    throw new Error('the filter did not send a response');
  }
  return { statusCode, body };
}

describe('AllExceptionsFilter', () => {
  let logError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the code, message and details of an ApiException', () => {
    const { statusCode, body } = run(
      new ApiException(
        HttpStatus.FORBIDDEN,
        'LEVEL_LOCKED',
        'Este nivel aún está bloqueado.',
      ),
    );
    expect(statusCode).toBe(403);
    expect(body).toMatchObject({
      statusCode: 403,
      code: 'LEVEL_LOCKED',
      message: 'Este nivel aún está bloqueado.',
      details: null,
    });
  });

  it.each([
    ['invalid', 400],
    ['unauthorized', 401],
    ['forbidden', 403],
    ['not-found', 404],
    ['conflict', 409],
    ['unavailable', 503],
  ] as const)('answers a %s domain error with %i', (kind, status) => {
    const { statusCode, body } = run(
      new DomainError(kind, 'SOME_CODE', 'Un mensaje.', { a: 1 }),
    );
    expect(statusCode).toBe(status);
    expect(body).toMatchObject({
      code: 'SOME_CODE',
      message: 'Un mensaje.',
      details: { a: 1 },
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('drops the query string from the path, since it may carry tokens', () => {
    expect(run(new NotFoundException()).body.path).toBe('/api/v1/things');
  });

  it('adds an ISO 8601 timestamp', () => {
    const { timestamp } = run(new NotFoundException()).body;
    expect(new Date(timestamp).toISOString()).toBe(timestamp);
  });

  it('maps framework exceptions to generic codes with Spanish messages', () => {
    expect(run(new NotFoundException('Cannot GET /x')).body).toMatchObject({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'El recurso solicitado no existe.',
    });
    expect(run(new BadRequestException('Unexpected token')).body).toMatchObject(
      {
        statusCode: 400,
        code: 'BAD_REQUEST',
      },
    );
  });

  it('maps rate limiting to TOO_MANY_REQUESTS', () => {
    expect(run(new ThrottlerException()).body).toMatchObject({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
    });
  });

  it('hides unexpected errors behind INTERNAL_ERROR and logs them', () => {
    const { statusCode, body } = run(new Error('db password is hunter2'));
    expect(statusCode).toBe(500);
    expect(body).toMatchObject({ code: 'INTERNAL_ERROR', details: null });
    expect(JSON.stringify(body)).not.toContain('hunter2');
    expect(logError).toHaveBeenCalledOnce();
  });
});
