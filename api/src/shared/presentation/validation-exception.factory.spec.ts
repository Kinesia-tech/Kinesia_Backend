import { HttpStatus } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { validationExceptionFactory } from './validation-exception.factory.js';

describe('validationExceptionFactory', () => {
  it('flattens nested errors into field paths and translates unknown fields', () => {
    const errors: ValidationError[] = [
      {
        property: 'email',
        constraints: { isEmail: 'email must be an email' },
        children: [],
      },
      {
        property: 'role',
        constraints: { whitelistValidation: 'property role should not exist' },
      },
      {
        property: 'address',
        children: [
          {
            property: 'city',
            constraints: { isNotEmpty: 'city should not be empty' },
            children: [],
          },
        ],
      },
    ];

    const exception = validationExceptionFactory(errors);

    expect(exception.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(exception.code).toBe('VALIDATION_ERROR');
    expect(exception.message).toBe('Los datos enviados no son válidos.');
    expect(exception.details).toEqual([
      { field: 'email', messages: ['email must be an email'] },
      { field: 'role', messages: ['Este campo no está permitido.'] },
      { field: 'address.city', messages: ['city should not be empty'] },
    ]);
  });
});
