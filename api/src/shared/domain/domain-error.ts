/** What went wrong, without knowing about HTTP. AllExceptionsFilter picks the status. */
export type DomainErrorKind =
  | 'invalid'
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'conflict'
  | 'unavailable';

/** An expected failure, with an English code and a Spanish message for the user. */
export class DomainError extends Error {
  constructor(
    readonly kind: DomainErrorKind,
    readonly code: string,
    message: string,
    readonly details: unknown = null,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Reports one field with the same shape as the DTO validation (DEC-41). */
export class InvalidFieldError extends DomainError {
  constructor(field: string, message: string) {
    super('invalid', 'VALIDATION_ERROR', 'Los datos enviados no son válidos.', [
      { field, messages: [message] },
    ]);
  }
}
