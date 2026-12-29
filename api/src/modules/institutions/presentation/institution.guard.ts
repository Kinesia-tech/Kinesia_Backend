import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import type { MembershipRole } from '../../../shared/domain/membership-role.js';
import {
  type AuthenticatedRequest,
  REQUIRED_INSTITUTION_ROLES,
} from '../../../shared/presentation/access.decorators.js';
import { InstitutionAccessService } from '../application/institution-access.service.js';

/** Global, after AuthGuard: checks the membership in the institution named by `:id`. */
@Injectable()
export class InstitutionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: InstitutionAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<
      MembershipRole[] | undefined
    >(REQUIRED_INSTITUTION_ROLES, [context.getHandler(), context.getClass()]);
    if (!roles) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) {
      throw new Error('InstitutionRoles used on a public route');
    }
    // Guards run before the pipes, so the format is checked here too.
    const id = request.params.id;
    if (!isUUID(id)) throw new BadRequestException();
    await this.access.authorize(request.user, id as string, roles);
    return true;
  }
}
