import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiException } from './api-exception.js';
import { genericErrorFor } from './error-codes.js';

export interface ErrorResponseBody {
  statusCode: number;
  code: string;
  message: string;
  details: unknown;
  path: string;
  timestamp: string;
}

/** Gives every error the shape of INSTRUCTIONS §5. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const body = this.toBody(exception, request);
    if (body.statusCode >= 500 && !(exception instanceof ApiException)) {
      this.logger.error(
        `Unhandled error on ${request.method} ${body.path}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown, request: Request): ErrorResponseBody {
    // The query string is dropped: it may carry one-time tokens.
    const path = (request.originalUrl ?? request.url).split('?')[0] ?? '';
    const timestamp = new Date().toISOString();

    if (exception instanceof ApiException) {
      return {
        statusCode: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        details: exception.details,
        path,
        timestamp,
      };
    }

    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const generic = genericErrorFor(statusCode);

    return {
      statusCode,
      code: generic.code,
      message: generic.message,
      details: null,
      path,
      timestamp,
    };
  }
}
