import type { PasswordHasher } from '../../../shared/domain/password-hasher.port.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import { assertNotBlocked } from '../../users/domain/account-access.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { UserStatus } from '../../users/domain/user.js';
import { InvalidCredentialsError } from '../domain/auth.errors.js';
import type { Session, SessionService } from './session.service.js';

export interface LoginInput {
  email: string;
  password: string;
}

export class LoginUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: SessionService,
    private readonly passwordHasher: PasswordHasher,
    private readonly transactions: TransactionRunner,
    /** Hash of a random password: verifying it costs the same as a real one. */
    private readonly decoyHash: string,
  ) {}

  async execute(input: LoginInput): Promise<Session> {
    const candidate = await this.users.findByEmail(input.email);
    // Always verify something, so the response time does not reveal which emails exist.
    const matches = await this.passwordHasher.verify(
      candidate?.passwordHash ?? this.decoyHash,
      input.password,
    );
    if (!candidate?.passwordHash || !matches) {
      throw new InvalidCredentialsError();
    }

    return this.transactions.run(async () => {
      const user = await this.users.lockById(candidate.id);
      // The password may have been reset while the old one was being verified.
      if (
        !user ||
        user.status === UserStatus.Deleted ||
        user.passwordHash !== candidate.passwordHash
      ) {
        throw new InvalidCredentialsError();
      }
      assertNotBlocked(user);
      return this.sessions.issue(user);
    });
  }
}
