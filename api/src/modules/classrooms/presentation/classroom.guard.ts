import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import type { AuthenticatedRequest } from '../../../shared/presentation/access.decorators.js';
import {
  type ClassroomAccessLevel,
  ClassroomAccessService,
} from '../application/classroom-access.service.js';

export const CLASSROOM_ACCESS_LEVEL = 'access:classroom-level';

/** Only the institution and the general administrator, not the teachers. */
export const ManagersOnly = () =>
  SetMetadata(
    CLASSROOM_ACCESS_LEVEL,
    'MANAGERS' satisfies ClassroomAccessLevel,
  );

/** On a controller, checks the access to the classroom in `:id` on every route. */
@Injectable()
export class ClassroomGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: ClassroomAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const level =
      this.reflector.get<ClassroomAccessLevel | undefined>(
        CLASSROOM_ACCESS_LEVEL,
        context.getHandler(),
      ) ?? 'STAFF';
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) throw new Error('ClassroomGuard used on a public route');
    // Guards run before the pipes, so the format is checked here too.
    const id = request.params.id;
    if (!isUUID(id)) throw new BadRequestException();
    await this.access.authorize(request.user, id as string, level);
    return true;
  }
}
