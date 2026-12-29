import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ThrottlerException, ThrottlerStorage } from '@nestjs/throttler';
import type { AuthenticatedRequest } from './access.decorators.js';

interface Limit {
  /** Milliseconds. */
  ttl: number;
  limit: number;
}

const USER_RATE_LIMIT = 'rate-limit:user';

/**
 * Counts by person. The global limit counts by IP, and a whole school can share one: a strict limit
 * there would block students who write their code at the same time.
 */
@Injectable()
export class UserRateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ThrottlerStorage) private readonly storage: ThrottlerStorage,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const handler = context.getHandler();
    const { ttl, limit } = this.reflector.get<Limit>(USER_RATE_LIMIT, handler);
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) throw new Error('UserRateLimit used on a public route');
    const key = `user:${context.getClass().name}.${handler.name}:${user.id}`;
    const { isBlocked } = await this.storage.increment(
      key,
      ttl,
      limit,
      ttl,
      'user',
    );
    if (isBlocked) throw new ThrottlerException();
    return true;
  }
}

/** For routes with a session. Runs after the global guards, so the person is known. */
export const UserRateLimit = (limit: Limit) =>
  applyDecorators(
    SetMetadata(USER_RATE_LIMIT, limit),
    UseGuards(UserRateLimitGuard),
  );
