import type { Clock } from '../../../shared/domain/clock.port.js';
import type { PasswordHasher } from '../../../shared/domain/password-hasher.port.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { ConsentService } from '../../legal/application/consent.service.js';
import { ConsentAcceptedAs } from '../../legal/domain/legal-consent.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { type User, UserStatus } from '../../users/domain/user.js';
import { InvalidLinkError } from '../domain/auth.errors.js';
import { PasswordTokenPurpose } from '../domain/password-token.js';
import type { RefreshTokenRepository } from '../domain/refresh-token.repository.js';
import type { PasswordLinkService } from './password-link.service.js';

export interface SetPasswordInput {
  token: string;
  newPassword: string;
}

/** What both links share: check, protect the password, and spend the link exactly once. */
export class PasswordLinkRedeemer {
  constructor(
    private readonly users: UserRepository,
    private readonly links: PasswordLinkService,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async redeem(
    input: SetPasswordInput,
    purpose: PasswordTokenPurpose,
    canUse: (user: User) => boolean,
    alsoDo: (user: User) => Promise<void> = () => Promise.resolve(),
  ): Promise<void> {
    // Checked before hashing, so invalid links are cheap to reject.
    const { userId } = await this.links.findUsable(input.token, purpose);
    const passwordHash = await this.passwordHasher.hash(input.newPassword);

    await this.transactions.run(async () => {
      const user = await this.users.lockById(userId);
      // Checked again under the lock: another request may have used the link.
      await this.links.findUsable(input.token, purpose);
      if (!user || user.status === UserStatus.Deleted || !canUse(user)) {
        throw new InvalidLinkError();
      }
      await this.users.updatePasswordHash(user.id, passwordHash);
      await this.links.consumeAllOfUser(user.id);
      await this.refreshTokens.revokeAllOfUser(user.id, this.clock.now());
      await alsoDo(user);
    });
  }
}

export class ResetPasswordUseCase {
  constructor(private readonly redeemer: PasswordLinkRedeemer) {}

  /** A blocked account may change its password, but still cannot log in. */
  execute(input: SetPasswordInput): Promise<void> {
    return this.redeemer.redeem(
      input,
      PasswordTokenPurpose.Reset,
      (user) => user.passwordHash !== null,
    );
  }
}

export class ActivateAccountUseCase {
  constructor(
    private readonly redeemer: PasswordLinkRedeemer,
    private readonly terms: ConsentService,
  ) {}

  async execute(input: SetPasswordInput): Promise<void> {
    const terms = await this.terms.getCurrent();
    await this.redeemer.redeem(
      input,
      PasswordTokenPurpose.Activation,
      (user) => user.passwordHash === null,
      (user) => this.terms.accept(user.id, terms, ConsentAcceptedAs.Self),
    );
  }
}
