import type { Clock } from '../../../shared/domain/clock.port.js';
import type { PasswordHasher } from '../../../shared/domain/password-hasher.port.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { AuditAction } from '../../audit/domain/audit-entry.js';
import type { PasswordTokenRepository } from '../../auth/domain/password-token.repository.js';
import type { RefreshTokenRepository } from '../../auth/domain/refresh-token.repository.js';
import type { MembershipService } from '../../institutions/application/membership.service.js';
import {
  AccountDeletedError,
  AdministratorOnlyError,
  LastAdministratorError,
  OwnAccountError,
  WrongPasswordError,
} from '../domain/account.errors.js';
import type { UserRepository } from '../domain/user.repository.js';
import {
  PlatformRole,
  type User,
  UserNotFoundError,
  UserStatus,
} from '../domain/user.js';

const ACTIONS: Record<UserStatus, AuditAction> = {
  [UserStatus.Active]: 'user.reactivated',
  [UserStatus.Suspended]: 'user.suspended',
  [UserStatus.Banned]: 'user.banned',
  [UserStatus.Deleted]: 'user.deleted',
};

export interface StatusChange {
  actorId: string;
  userId: string;
  status: UserStatus;
  reason: string | null;
}

/** Every change of account status goes through here, so none forgets sessions or the audit log. */
export class AccountService {
  constructor(
    private readonly users: UserRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly passwordTokens: PasswordTokenRepository,
    private readonly memberships: MembershipService,
    private readonly audit: AuditService,
    private readonly passwordHasher: PasswordHasher,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async changeAsAdministrator(change: StatusChange): Promise<User> {
    if (change.actorId === change.userId) throw new OwnAccountError();
    return this.transactions.run(async () => {
      // Locking them all makes these operations run one at a time.
      const administrators = await this.users.lockActiveAdministrators();
      if (!administrators.some((admin) => admin.id === change.actorId)) {
        // Another administrator blocked the actor while this request was waiting.
        throw new AdministratorOnlyError();
      }
      const user = await this.users.lockById(change.userId);
      if (!user) throw new UserNotFoundError();
      if (user.status === change.status) return user;
      if (
        user.status === UserStatus.Deleted &&
        change.status !== UserStatus.Active
      ) {
        throw new AccountDeletedError();
      }
      return this.apply(user, change);
    });
  }

  async deleteOwn(userId: string, password: string): Promise<void> {
    const candidate = await this.users.findById(userId);
    if (!candidate) throw new UserNotFoundError();
    const matches =
      candidate.passwordHash !== null &&
      (await this.passwordHasher.verify(candidate.passwordHash, password));
    if (!matches) throw new WrongPasswordError('password');

    await this.transactions.run(async () => {
      if (candidate.platformRole === PlatformRole.Admin) {
        // Before the account itself, in the same order as the other operations.
        const administrators = await this.users.lockActiveAdministrators();
        if (!administrators.some((admin) => admin.id !== userId)) {
          throw new LastAdministratorError();
        }
      }
      const user = await this.users.lockById(userId);
      if (!user || user.status !== UserStatus.Active) {
        throw new UserNotFoundError();
      }
      if (user.passwordHash !== candidate.passwordHash) {
        throw new WrongPasswordError('password');
      }
      await this.apply(user, {
        actorId: userId,
        userId,
        status: UserStatus.Deleted,
        reason: null,
      });
    });
  }

  private async apply(user: User, change: StatusChange): Promise<User> {
    const now = this.clock.now();
    const deletedAt = change.status === UserStatus.Deleted ? now : null;
    if (change.status === UserStatus.Deleted) {
      // Rejects the change if an institution would be left without an administrator.
      await this.memberships.endAllOfUser(change.actorId, user.id);
    }
    await this.users.updateStatus(user.id, change.status, deletedAt);
    if (change.status !== UserStatus.Active) {
      await this.refreshTokens.revokeAllOfUser(user.id, now);
      // A recovery link asked for before the block must not outlive it.
      await this.passwordTokens.useAllOfUser(user.id, now);
    }
    await this.audit.record({
      actorUserId: change.actorId,
      action: ACTIONS[change.status],
      entityType: 'user',
      entityId: user.id,
      metadata: { from: user.status, to: change.status, reason: change.reason },
    });
    return { ...user, status: change.status, deletedAt };
  }
}
