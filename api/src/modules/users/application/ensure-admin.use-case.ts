import type { PasswordHasher } from '../../../shared/domain/password-hasher.port.js';
import { createWithPublicCode } from '../../../shared/domain/public-code.js';
import type { UserRepository } from '../domain/user.repository.js';
import { PlatformRole, type User } from '../domain/user.js';

export interface EnsureAdminInput {
  email: string;
  password: string;
}

export interface EnsureAdminResult {
  created: boolean;
  user: User;
}

export class AdminEmailInUseError extends Error {
  constructor() {
    super(
      'ADMIN_EMAIL belongs to an account that is not an administrator; nothing was changed',
    );
    this.name = 'AdminEmailInUseError';
  }
}

/** Creates the first administrator. An existing account is never modified, not even its password. */
export class EnsureAdminUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async execute(input: EnsureAdminInput): Promise<EnsureAdminResult> {
    const existing = await this.users.findByEmail(input.email);
    if (existing) {
      // Promoting someone else's account silently would be a privilege escalation.
      if (existing.platformRole !== PlatformRole.Admin) {
        throw new AdminEmailInUseError();
      }
      return { created: false, user: existing };
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const user = await createWithPublicCode('KIN', (userCode) =>
      this.users.create({
        userCode,
        firstName: 'Administrador',
        lastName: 'General',
        email: input.email,
        passwordHash,
        birthDate: null,
        platformRole: PlatformRole.Admin,
      }),
    );
    return { created: true, user };
  }
}
