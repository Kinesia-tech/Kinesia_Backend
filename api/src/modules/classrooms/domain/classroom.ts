import { DomainError } from '../../../shared/domain/domain-error.js';

export enum ClassroomStatus {
  Active = 'ACTIVE',
  Archived = 'ARCHIVED',
}

export interface Classroom {
  id: string;
  institutionId: string;
  /** CLS-XXXXXX. Lets a person ask to join, never enter by itself. */
  code: string;
  name: string;
  description: string | null;
  status: ClassroomStatus;
  createdBy: string;
  createdAt: Date;
}

export type NewClassroom = Pick<
  Classroom,
  'institutionId' | 'code' | 'name' | 'description' | 'createdBy'
>;
export type ClassroomChanges = Partial<Pick<Classroom, 'name' | 'description'>>;

/** Also the answer to people who may not see it, so its existence is not revealed (DEC-69). */
export class ClassroomNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'NOT_FOUND', 'La clase no existe.');
  }
}

/** The same for unknown, archived and suspended, so trying codes tells nothing. */
export class ClassroomCodeNotFoundError extends DomainError {
  constructor() {
    super(
      'not-found',
      'CLASSROOM_CODE_NOT_FOUND',
      'No encontramos una clase disponible con ese código.',
    );
  }
}

export class ClassroomArchivedError extends DomainError {
  constructor() {
    super(
      'conflict',
      'CLASSROOM_ARCHIVED',
      'La clase está archivada y ya no se puede cambiar.',
    );
  }
}

export class ClassroomHasStudentsError extends DomainError {
  constructor() {
    super(
      'conflict',
      'CLASSROOM_HAS_STUDENTS',
      'La clase tiene estudiantes. Retíralos antes de archivarla.',
    );
  }
}
