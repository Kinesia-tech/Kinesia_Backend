import type { Clock } from '../../../shared/domain/clock.port.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import { assertNotBlocked } from '../../users/domain/account-access.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { UserStatus } from '../../users/domain/user.js';
import { NotAuthenticatedError } from '../domain/auth.errors.js';
import { hashToken } from '../domain/opaque-token.js';
import type { RefreshTokenRepository } from '../domain/refresh-token.repository.js';
import { refreshTokenState } from '../domain/refresh-token.js';
import type { Session, SessionService } from './session.service.js';

export class RefreshSessionUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly sessions: SessionService,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async execute(refreshToken: string | undefined): Promise<Session> {
    if (!refreshToken) throw new NotAuthenticatedError();
    const tokenHash = hashToken(refreshToken);
    const found = await this.refreshTokens.findByTokenHash(tokenHash);
    if (!found) throw new NotAuthenticatedError();

    const session = await this.transactions.run(async () => {
      // Session changes of one person happen one at a time: a rotation cannot
      // slip a new token into a family that is being revoked.
      const user = await this.users.lockById(found.userId);
      const token = await this.refreshTokens.findByTokenHash(tokenHash);
      if (!user || !token) return null;

      const now = this.clock.now();
      const state = refreshTokenState(token, now);
      if (state === 'reused') {
        await this.refreshTokens.revokeFamily(token.familyId, now);
        // Returned, not thrown: an error would roll the revocation back.
        return null;
      }
      if (state === 'rejected' || user.status === UserStatus.Deleted) {
        return null;
      }
      assertNotBlocked(user);

      // Within the grace period the first rotation keeps its time.
      if (!token.rotatedAt) await this.refreshTokens.markRotated(token.id, now);
      return this.sessions.issue(user, token.familyId);
    });

    if (!session) throw new NotAuthenticatedError();
    return session;
  }
}
