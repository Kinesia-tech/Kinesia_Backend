import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { ErrorResponseDto } from './error-response.dto.js';

export const IS_PUBLIC = 'access:public';
export const REQUIRED_PLATFORM_ROLE = 'access:platform-role';

/** What AuthGuard leaves in the request. */
export interface AuthenticatedUser {
  id: string;
  platformRole: 'ADMIN' | 'USER';
}

export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

/** Every route needs a session unless it is marked with this. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Documents a route that needs a session. The guard is global. */
export const Authenticated = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ type: ErrorResponseDto }),
    ApiForbiddenResponse({ type: ErrorResponseDto }),
  );

/** Only the general administrator. */
export const AdminOnly = () =>
  applyDecorators(
    SetMetadata(REQUIRED_PLATFORM_ROLE, 'ADMIN'),
    Authenticated(),
  );

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user) throw new Error('CurrentUser used on a public route');
    return user;
  },
);
