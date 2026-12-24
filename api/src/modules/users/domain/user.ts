import { DomainError } from '../../../shared/domain/domain-error.js';

export enum PlatformRole {
  Admin = 'ADMIN',
  User = 'USER',
}

export enum UserStatus {
  Active = 'ACTIVE',
  Suspended = 'SUSPENDED',
  Banned = 'BANNED',
  Deleted = 'DELETED',
}

export interface User {
  id: string;
  userCode: string;
  firstName: string;
  /** Null only for institution accounts. */
  lastName: string | null;
  email: string;
  /** Null until the account is activated. */
  passwordHash: string | null;
  phone: string | null;
  /** YYYY-MM-DD, without time or zone. */
  birthDate: string | null;
  avatarKey: string | null;
  platformRole: PlatformRole;
  status: UserStatus;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewUser = Pick<
  User,
  | 'userCode'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'passwordHash'
  | 'birthDate'
  | 'platformRole'
>;

export type ProfileChanges = Partial<
  Pick<User, 'firstName' | 'lastName' | 'phone' | 'avatarKey'>
>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class EmailTakenError extends DomainError {
  constructor() {
    // The address is left out: errors can end up in logs.
    super('conflict', 'EMAIL_TAKEN', 'Este correo ya está registrado.');
  }
}

export class UserNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'NOT_FOUND', 'La cuenta no existe.');
  }
}
