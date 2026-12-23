import { localDate } from '../../../shared/domain/calendar.js';
import type { Clock } from '../../../shared/domain/clock.port.js';
import type { PasswordHasher } from '../../../shared/domain/password-hasher.port.js';
import { createWithPublicCode } from '../../../shared/domain/public-code.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { ConsentService } from '../../legal/application/consent.service.js';
import { ConsentAcceptedAs } from '../../legal/domain/legal-consent.js';
import { assertBirthDate, isMinorOn } from '../../users/domain/birth-date.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { PlatformRole } from '../../users/domain/user.js';
import { GuardianDeclarationRequiredError } from '../domain/auth.errors.js';
import type { Session, SessionService } from './session.service.js';

export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  birthDate: string;
  guardianDeclaration: boolean;
}

export class RegisterUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly terms: ConsentService,
    private readonly sessions: SessionService,
    private readonly passwordHasher: PasswordHasher,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async execute(input: RegisterInput): Promise<Session> {
    const today = localDate(this.clock.now());
    assertBirthDate(today, input.birthDate);
    const isMinor = isMinorOn(today, input.birthDate);
    if (isMinor && !input.guardianDeclaration) {
      throw new GuardianDeclarationRequiredError();
    }

    const terms = await this.terms.getCurrent();
    // Slow on purpose, so it stays out of the transaction.
    const passwordHash = await this.passwordHasher.hash(input.password);

    return this.transactions.run(async () => {
      const user = await createWithPublicCode('KIN', (userCode) =>
        this.users.create({
          userCode,
          firstName: input.firstName,
          lastName: input.lastName,
          email: input.email,
          passwordHash,
          birthDate: input.birthDate,
          platformRole: PlatformRole.User,
        }),
      );
      await this.terms.accept(
        user.id,
        terms,
        isMinor ? ConsentAcceptedAs.LegalGuardian : ConsentAcceptedAs.Self,
      );
      return this.sessions.issue(user);
    });
  }
}
