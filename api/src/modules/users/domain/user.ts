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

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class EmailTakenError extends Error {
  constructor() {
    // The address is left out: errors end up in logs.
    super('Email already in use');
    this.name = 'EmailTakenError';
  }
}
