import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiException } from '../../../shared/presentation/api-exception.js';
import {
  SESSION_HTTP_SETTINGS,
  type SessionHttpSettings,
} from './session-http.js';

/**
 * For routes that act on the cookie alone. With SameSite=None any site could make the browser
 * send it, and CORS only hides the answer. Browsers always send Origin in a POST.
 */
@Injectable()
export class AllowedOriginGuard implements CanActivate {
  constructor(
    @Inject(SESSION_HTTP_SETTINGS)
    private readonly settings: SessionHttpSettings,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const { origin } = context.switchToHttp().getRequest<Request>().headers;
    if (!origin || !this.settings.allowedOrigins.includes(origin)) {
      throw new ApiException(
        HttpStatus.FORBIDDEN,
        'ORIGIN_NOT_ALLOWED',
        'Esta solicitud no viene de un sitio permitido.',
      );
    }
    return true;
  }
}
