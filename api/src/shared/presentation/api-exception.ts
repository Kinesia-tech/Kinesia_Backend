import { HttpException, HttpStatus } from '@nestjs/common';

export interface FieldError {
  field: string;
  messages: string[];
}

export interface ApiExceptionBody {
  code: string;
  message: string;
  details: unknown;
}

/** An HTTP error with an explicit English code and a Spanish message for the user. */
export class ApiException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: string,
    message: string,
    readonly details: unknown = null,
  ) {
    super({ code, message, details } satisfies ApiExceptionBody, status);
  }
}
