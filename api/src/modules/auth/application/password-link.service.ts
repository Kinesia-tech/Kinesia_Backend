import type { Clock } from '../../../shared/domain/clock.port.js';
import { InvalidLinkError } from '../domain/auth.errors.js';
import { generateOpaqueToken, hashToken } from '../domain/opaque-token.js';
import type { PasswordTokenRepository } from '../domain/password-token.repository.js';
import {
  isPasswordTokenUsable,
  PASSWORD_TOKEN_TTL_MS,
  type PasswordToken,
  PasswordTokenPurpose,
} from '../domain/password-token.js';

/** Frontend routes of FRONTEND_INTEGRATION §4. */
const PATHS: Record<PasswordTokenPurpose, string> = {
  [PasswordTokenPurpose.Reset]: '/reset-password',
  [PasswordTokenPurpose.Activation]: '/activate',
};

/** One-time links to set a password. `institutions` uses `create` to activate their accounts. */
export class PasswordLinkService {
  constructor(
    private readonly passwordTokens: PasswordTokenRepository,
    private readonly clock: Clock,
    private readonly frontendUrl: string,
  ) {}

  /** The link is returned only here: the database keeps just the hash. */
  async create(userId: string, purpose: PasswordTokenPurpose): Promise<string> {
    const { value, hash } = generateOpaqueToken();
    await this.passwordTokens.create({
      userId,
      purpose,
      tokenHash: hash,
      expiresAt: new Date(
        this.clock.now().getTime() + PASSWORD_TOKEN_TTL_MS[purpose],
      ),
    });
    return `${this.frontendUrl}${PATHS[purpose]}?token=${value}`;
  }

  async findUsable(
    tokenValue: string,
    purpose: PasswordTokenPurpose,
  ): Promise<PasswordToken> {
    const token = await this.passwordTokens.findByTokenHash(
      hashToken(tokenValue),
    );
    if (!token || !isPasswordTokenUsable(token, purpose, this.clock.now())) {
      throw new InvalidLinkError();
    }
    return token;
  }

  /** Using one link invalidates the others of the same person. */
  async consumeAllOfUser(userId: string): Promise<void> {
    await this.passwordTokens.useAllOfUser(userId, this.clock.now());
  }
}
