import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  type AuthenticatedRequest,
  type AuthenticatedUser,
  IS_PUBLIC,
  REQUIRED_PLATFORM_ROLE,
} from '../../../shared/presentation/access.decorators.js';
import { AuthenticateUseCase } from '../application/authenticate.use-case.js';

/** Global: a new route is private unless it says otherwise. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authenticate: AuthenticateUseCase,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = /^Bearer (\S+)$/i.exec(
      request.headers.authorization ?? '',
    )?.[1];
    const user = await this.authenticate.execute(token);
    const current: AuthenticatedUser = {
      id: user.id,
      platformRole: user.platformRole,
    };
    request.user = current;

    // The role comes from the database, not from the token.
    const required = this.reflector.getAllAndOverride<
      AuthenticatedUser['platformRole']
    >(REQUIRED_PLATFORM_ROLE, targets);
    if (required && current.platformRole !== required)
      throw new ForbiddenException();
    return true;
  }
}
