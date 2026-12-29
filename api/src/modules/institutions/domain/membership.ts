import { DomainError } from '../../../shared/domain/domain-error.js';
import type { MembershipRole } from '../../../shared/domain/membership-role.js';

export enum MembershipStatus {
  Active = 'ACTIVE',
  Removed = 'REMOVED',
}

/** One row per person and institution. Coming back reactivates it (DEC-61). */
export interface Membership {
  id: string;
  institutionId: string;
  userId: string;
  role: MembershipRole;
  status: MembershipStatus;
  /** Start of the current period. The audit log keeps the earlier ones. */
  joinedAt: Date;
  endedAt: Date | null;
}

export class MembershipNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'NOT_FOUND', 'Esta persona no es docente del colegio.');
  }
}

export class AdministratorNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'NOT_FOUND', 'Esta persona no administra el colegio.');
  }
}

export class PersonNotFoundError extends DomainError {
  constructor() {
    super(
      'not-found',
      'PERSON_NOT_FOUND',
      'No encontramos a nadie con ese código.',
    );
  }
}

export class AlreadyMemberError extends DomainError {
  constructor() {
    super(
      'conflict',
      'ALREADY_MEMBER',
      'Esta persona ya es docente o administra el colegio.',
    );
  }
}

export class ActiveStudentError extends DomainError {
  constructor() {
    super(
      'conflict',
      'ACTIVE_STUDENT',
      'Esta persona es estudiante del colegio. Primero debe salir de sus clases.',
    );
  }
}

export class LastInstitutionAdminError extends DomainError {
  constructor() {
    super(
      'conflict',
      'LAST_INSTITUTION_ADMIN',
      'Esta cuenta es la única que administra un colegio. Antes debe haber otra.',
    );
  }
}

export class InstitutionRoleRequiredError extends DomainError {
  constructor() {
    super(
      'forbidden',
      'FORBIDDEN',
      'No tienes permiso para realizar esta acción.',
    );
  }
}

export class AdministratorNotActiveError extends DomainError {
  constructor() {
    super(
      'conflict',
      'ACCOUNT_NOT_ACTIVE',
      'Ese correo pertenece a una cuenta bloqueada o eliminada. Reactívala primero.',
    );
  }
}
