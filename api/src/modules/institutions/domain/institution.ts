import { DomainError } from '../../../shared/domain/domain-error.js';

export enum InstitutionStatus {
  Active = 'ACTIVE',
  Suspended = 'SUSPENDED',
  Deleted = 'DELETED',
}

export interface Institution {
  id: string;
  /** INS-XXXXXX. Only identifies it: it gives no access. */
  code: string;
  name: string;
  contactEmail: string;
  logoKey: string | null;
  status: InstitutionStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type NewInstitution = Pick<
  Institution,
  'code' | 'name' | 'contactEmail'
>;
export type InstitutionChanges = Partial<
  Pick<Institution, 'name' | 'contactEmail' | 'logoKey'>
>;

/** Also the answer to people outside the institution, so its existence is not revealed. */
export class InstitutionNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'NOT_FOUND', 'El colegio no existe.');
  }
}

export class InstitutionSuspendedError extends DomainError {
  constructor() {
    super(
      'forbidden',
      'INSTITUTION_SUSPENDED',
      'El colegio está suspendido. Tu espacio personal sigue disponible.',
    );
  }
}

export class InstitutionDeletedError extends DomainError {
  constructor() {
    super(
      'conflict',
      'INSTITUTION_DELETED',
      'El colegio está eliminado. Solo se puede reactivar.',
    );
  }
}

export class AlreadyActivatedError extends DomainError {
  constructor() {
    super(
      'conflict',
      'ALREADY_ACTIVATED',
      'La cuenta del colegio ya está activada. Si olvidó la contraseña, puede recuperarla.',
    );
  }
}

export class SeveralPendingAdministratorsError extends DomainError {
  constructor() {
    super(
      'conflict',
      'SEVERAL_PENDING_ADMINISTRATORS',
      'Hay varias cuentas sin activar en este colegio. Indica para cuál es el enlace.',
    );
  }
}

export class InstitutionWithoutAdministratorError extends DomainError {
  constructor() {
    super(
      'conflict',
      'INSTITUTION_WITHOUT_ADMIN',
      'El colegio no tiene quien lo administre. Agrega a alguien antes de reactivarlo.',
    );
  }
}
