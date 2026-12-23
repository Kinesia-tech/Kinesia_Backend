import { JwtService } from '@nestjs/jwt';
import type { Clock } from '../../../shared/domain/clock.port.js';
import type { AccessTokenPort } from '../domain/access-token.port.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const ALGORITHM = 'HS256';

export class JwtAccessTokenAdapter implements AccessTokenPort {
  private readonly jwt: JwtService;

  constructor(
    secret: string,
    private readonly clock: Clock,
  ) {
    this.jwt = new JwtService({ secret });
  }

  sign(claims: { userId: string; platformRole: string }): Promise<string> {
    return this.jwt.signAsync(
      {
        sub: claims.userId,
        platformRole: claims.platformRole,
        iat: this.nowInSeconds(),
      },
      { algorithm: ALGORITHM, expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );
  }

  async verify(token: string): Promise<{ userId: string } | null> {
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token, {
        algorithms: [ALGORITHM],
        clockTimestamp: this.nowInSeconds(),
      });
      return { userId: sub };
    } catch {
      return null;
    }
  }

  private nowInSeconds(): number {
    return Math.floor(this.clock.now().getTime() / 1000);
  }
}
