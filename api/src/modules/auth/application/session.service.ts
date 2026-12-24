import { randomUUID } from 'node:crypto';
import type { Clock } from '../../../shared/domain/clock.port.js';
import type {
  GetMyProfileUseCase,
  MyProfile,
} from '../../users/application/get-my-profile.use-case.js';
import type { User } from '../../users/domain/user.js';
import type { AccessTokenPort } from '../domain/access-token.port.js';
import { generateOpaqueToken } from '../domain/opaque-token.js';
import type { RefreshTokenRepository } from '../domain/refresh-token.repository.js';
import { REFRESH_TOKEN_TTL_MS } from '../domain/refresh-token.js';

export interface Session {
  accessToken: string;
  /** Goes only in the cookie, never in the response body. */
  refreshToken: string;
  user: MyProfile;
}

export class SessionService {
  constructor(
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly accessTokens: AccessTokenPort,
    private readonly profiles: GetMyProfileUseCase,
    private readonly clock: Clock,
  ) {}

  /** Starts a session, or continues one when `familyId` is given. */
  async issue(user: User, familyId: string = randomUUID()): Promise<Session> {
    const { value, hash } = generateOpaqueToken();
    await this.refreshTokens.create({
      userId: user.id,
      tokenHash: hash,
      familyId,
      expiresAt: new Date(this.clock.now().getTime() + REFRESH_TOKEN_TTL_MS),
    });
    return {
      accessToken: await this.accessTokens.sign({
        userId: user.id,
        platformRole: user.platformRole,
      }),
      refreshToken: value,
      user: await this.profiles.execute(user),
    };
  }
}
