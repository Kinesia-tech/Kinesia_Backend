import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  Authenticated,
  type AuthenticatedUser,
  CurrentUser,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { STRICT_RATE_LIMIT } from '../../../shared/presentation/rate-limits.js';
import { ChangePasswordUseCase } from '../application/change-password.use-case.js';
import { AuthResponseDto, ChangePasswordDto } from './auth.dto.js';
import {
  sendSession,
  SESSION_HTTP_SETTINGS,
  type SessionHttpSettings,
} from './session-http.js';

/** Under /users/me, but here because it opens a session. */
@ApiTags('profile')
@Authenticated()
@Controller('users/me')
export class PasswordController {
  constructor(
    private readonly changePassword: ChangePasswordUseCase,
    @Inject(SESSION_HTTP_SETTINGS)
    private readonly http: SessionHttpSettings,
  ) {}

  @Throttle(STRICT_RATE_LIMIT)
  @Post('password')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Change your password. Closes the other sessions',
  })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  async change(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ChangePasswordDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const session = await this.changePassword.execute({
      userId: user.id,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    return sendSession(session, response, this.http);
  }
}
