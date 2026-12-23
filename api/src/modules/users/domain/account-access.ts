import { DomainError } from '../../../shared/domain/domain-error.js';
import { type User, UserStatus } from './user.js';

export class AccountSuspendedError extends DomainError {
  constructor() {
    super('forbidden', 'ACCOUNT_SUSPENDED', 'Tu cuenta está suspendida.');
  }
}

export class AccountBannedError extends DomainError {
  constructor() {
    super('forbidden', 'ACCOUNT_BANNED', 'Tu cuenta fue bloqueada.');
  }
}

/** Deleted accounts are not handled here: for the outside they do not exist. */
export function assertNotBlocked(user: Pick<User, 'status'>): void {
  if (user.status === UserStatus.Suspended) throw new AccountSuspendedError();
  if (user.status === UserStatus.Banned) throw new AccountBannedError();
}
