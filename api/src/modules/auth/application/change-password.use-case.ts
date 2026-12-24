import type { Clock } from '../../../shared/domain/clock.port.js';
import type { PasswordHasher } from '../../../shared/domain/password-hasher.port.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import { assertNotBlocked } from '../../users/domain/account-access.js';
import { WrongPasswordError } from '../../users/domain/account.errors.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { UserStatus } from '../../users/domain/user.js';
import { NotAuthenticatedError } from '../domain/auth.errors.js';
import type { RefreshTokenRepository } from '../domain/refresh-token.repository.js';
import type { PasswordLinkService } from './password-link.service.js';
import type { Session, SessionService } from './session.service.js';

export interface ChangePasswordInput {
  userId: string;
  currentPassword: string;
  newPassword: string;
}

export class ChangePasswordUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly links: PasswordLinkService,
    private readonly sessions: SessionService,
    private readonly passwordHasher: PasswordHasher,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /** Closes every session and returns a new one for the device that asked. */
  async execute(input: ChangePasswordInput): Promise<Session> {
    const candidate = await this.users.findById(input.userId);
    if (!candidate?.passwordHash) throw new NotAuthenticatedError();
    const matches = await this.passwordHasher.verify(
      candidate.passwordHash,
      input.currentPassword,
    );
    if (!matches) throw new WrongPasswordError('currentPassword');
    const passwordHash = await this.passwordHasher.hash(input.newPassword);

    return this.transactions.run(async () => {
      const user = await this.users.lockById(input.userId);
      if (!user || user.status === UserStatus.Deleted) {
        throw new NotAuthenticatedError();
      }
      assertNotBlocked(user);
      if (user.passwordHash !== candidate.passwordHash) {
        // Someone changed it while the old one was being verified.
        throw new WrongPasswordError('currentPassword');
      }
      await this.users.updatePasswordHash(user.id, passwordHash);
      await this.links.consumeAllOfUser(user.id);
      await this.refreshTokens.revokeAllOfUser(user.id, this.clock.now());
      return this.sessions.issue({ ...user, passwordHash });
    });
  }
}
