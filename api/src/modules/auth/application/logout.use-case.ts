import type { Clock } from '../../../shared/domain/clock.port.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { hashToken } from '../domain/opaque-token.js';
import type { RefreshTokenRepository } from '../domain/refresh-token.repository.js';

export class LogoutUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /** Closes the session of the cookie. Without a valid one there is nothing to close. */
  async current(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const token = await this.refreshTokens.findByTokenHash(
      hashToken(refreshToken),
    );
    if (!token) return;
    await this.transactions.run(async () => {
      await this.users.lockById(token.userId);
      await this.refreshTokens.revokeFamily(token.familyId, this.clock.now());
    });
  }

  async everywhere(userId: string): Promise<void> {
    await this.transactions.run(async () => {
      await this.users.lockById(userId);
      await this.refreshTokens.revokeAllOfUser(userId, this.clock.now());
    });
  }
}
