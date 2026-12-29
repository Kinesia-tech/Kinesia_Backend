import { DomainError } from '../../../shared/domain/domain-error.js';

export enum ClassroomRequestType {
  Join = 'JOIN',
  Leave = 'LEAVE',
}

export enum ClassroomRequestStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
  Cancelled = 'CANCELLED',
}

export interface ClassroomRequest {
  id: string;
  classroomId: string;
  userId: string;
  type: ClassroomRequestType;
  status: ClassroomRequestStatus;
  message: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export class RequestNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'NOT_FOUND', 'La solicitud no existe.');
  }
}

export class RequestAlreadyPendingError extends DomainError {
  constructor() {
    super(
      'conflict',
      'REQUEST_ALREADY_PENDING',
      'Ya tienes una solicitud pendiente para esta clase.',
    );
  }
}

export class RequestAlreadyResolvedError extends DomainError {
  constructor() {
    super(
      'conflict',
      'REQUEST_ALREADY_RESOLVED',
      'Esta solicitud ya fue respondida o cancelada.',
    );
  }
}

export class StaffCannotJoinError extends DomainError {
  constructor() {
    super(
      'conflict',
      'STAFF_CANNOT_JOIN',
      'Una persona que enseña o administra en el colegio no puede ser estudiante allí.',
    );
  }
}

export class RequesterNotActiveError extends DomainError {
  constructor() {
    super(
      'conflict',
      'ACCOUNT_NOT_ACTIVE',
      'La cuenta de esta persona no está activa. No puede entrar a la clase.',
    );
  }
}
