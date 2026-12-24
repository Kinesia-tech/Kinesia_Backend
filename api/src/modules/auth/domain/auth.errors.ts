import { DomainError } from '../../../shared/domain/domain-error.js';

/** Same answer for an unknown email, a wrong password and a deleted account. */
export class InvalidCredentialsError extends DomainError {
  constructor() {
    super(
      'unauthorized',
      'INVALID_CREDENTIALS',
      'El correo o la contraseña no son correctos.',
    );
  }
}

export class NotAuthenticatedError extends DomainError {
  constructor() {
    super('unauthorized', 'UNAUTHORIZED', 'Debes iniciar sesión.');
  }
}

export class GuardianDeclarationRequiredError extends DomainError {
  constructor() {
    super(
      'invalid',
      'GUARDIAN_DECLARATION_REQUIRED',
      'Como la persona es menor de 18 años, su representante legal debe autorizar la cuenta.',
    );
  }
}

/** Does not say why: unknown, used, expired and wrong-purpose links look the same. */
export class InvalidLinkError extends DomainError {
  constructor() {
    super(
      'invalid',
      'INVALID_OR_EXPIRED_LINK',
      'El enlace no es válido o ya venció. Solicita uno nuevo.',
    );
  }
}
