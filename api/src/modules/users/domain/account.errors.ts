import {
  DomainError,
  InvalidFieldError,
} from '../../../shared/domain/domain-error.js';

/** A 400, not a 401: the frontend answers a 401 by refreshing the session and trying again. */
export class WrongPasswordError extends InvalidFieldError {
  constructor(field: 'password' | 'currentPassword') {
    super(field, 'La contraseña no es correcta.');
  }
}

export class LastAdministratorError extends DomainError {
  constructor() {
    super(
      'conflict',
      'LAST_ADMINISTRATOR',
      'Eres el único administrador general. Antes de salir debe haber otro.',
    );
  }
}

export class OwnAccountError extends DomainError {
  constructor() {
    super(
      'conflict',
      'OWN_ACCOUNT',
      'No puedes cambiar el estado de tu propia cuenta desde aquí.',
    );
  }
}

export class AccountDeletedError extends DomainError {
  constructor() {
    super(
      'conflict',
      'ACCOUNT_DELETED',
      'La cuenta está eliminada. Solo se puede reactivar.',
    );
  }
}

export class AdministratorOnlyError extends DomainError {
  constructor() {
    super(
      'forbidden',
      'FORBIDDEN',
      'No tienes permiso para realizar esta acción.',
    );
  }
}
