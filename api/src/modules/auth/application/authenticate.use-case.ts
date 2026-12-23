import { assertNotBlocked } from '../../users/domain/account-access.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { type User, UserStatus } from '../../users/domain/user.js';
import type { AccessTokenPort } from '../domain/access-token.port.js';
import { NotAuthenticatedError } from '../domain/auth.errors.js';

export class AuthenticateUseCase {
  constructor(
    private readonly accessTokens: AccessTokenPort,
    private readonly users: UserRepository,
  ) {}

  /** Reads the account on every request, so a suspension takes effect at once (DEC-36). */
  async execute(accessToken: string | undefined): Promise<User> {
    const claims = accessToken
      ? await this.accessTokens.verify(accessToken)
      : null;
    const user = claims && (await this.users.findById(claims.userId));
    if (!user || user.status === UserStatus.Deleted) {
      throw new NotAuthenticatedError();
    }
    assertNotBlocked(user);
    return user;
  }
}
