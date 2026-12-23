import { HttpStatus } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { ApiException, type FieldError } from './api-exception.js';
import { VALIDATION_MESSAGES } from './validation-messages.js';

const SPANISH_CONSTRAINT_MESSAGES: Record<string, string> = {
  whitelistValidation: VALIDATION_MESSAGES.unknownField,
};

function collect(
  errors: ValidationError[],
  parentPath: string,
  into: FieldError[],
): void {
  for (const error of errors) {
    const field = parentPath
      ? `${parentPath}.${error.property}`
      : error.property;
    if (error.constraints) {
      into.push({
        field,
        messages: Object.entries(error.constraints).map(
          ([constraint, message]) =>
            SPANISH_CONSTRAINT_MESSAGES[constraint] ?? message,
        ),
      });
    }
    if (error.children && error.children.length > 0) {
      collect(error.children, field, into);
    }
  }
}

/** Flattens class-validator errors into `details: [{ field, messages }]` (DEC-41). */
export function flattenValidationErrors(
  errors: ValidationError[],
): FieldError[] {
  const fieldErrors: FieldError[] = [];
  collect(errors, '', fieldErrors);
  return fieldErrors;
}

export function validationExceptionFactory(
  errors: ValidationError[],
): ApiException {
  return new ApiException(
    HttpStatus.BAD_REQUEST,
    'VALIDATION_ERROR',
    'Los datos enviados no son válidos.',
    flattenValidationErrors(errors),
  );
}
