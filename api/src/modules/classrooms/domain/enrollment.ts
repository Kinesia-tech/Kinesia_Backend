import { DomainError } from '../../../shared/domain/domain-error.js';

export enum EnrollmentStatus {
  Active = 'ACTIVE',
  Removed = 'REMOVED',
}

/** One row per classroom and membership. Coming back reactivates it, with its progress. */
export interface Enrollment {
  id: string;
  classroomId: string;
  membershipId: string;
  institutionId: string;
  status: EnrollmentStatus;
  enrolledAt: Date;
  endedAt: Date | null;
}

export class EnrollmentNotFoundError extends DomainError {
  constructor() {
    super(
      'not-found',
      'NOT_FOUND',
      'Esta persona no es estudiante de la clase.',
    );
  }
}

export class AlreadyEnrolledError extends DomainError {
  constructor() {
    super('conflict', 'ALREADY_ENROLLED', 'Ya estás en esta clase.');
  }
}
