import { setTimeout as delay } from 'node:timers/promises';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  Authenticated,
  type AuthenticatedUser,
  CurrentUser,
  Public,
} from '../../../shared/presentation/access.decorators.js';
import { ErrorResponseDto } from '../../../shared/presentation/error-response.dto.js';
import { MeDto } from '../../../shared/presentation/me.dto.js';
import { GetMeUseCase } from '../application/get-me.use-case.js';
import { LoginUseCase } from '../application/login.use-case.js';
import { LogoutUseCase } from '../application/logout.use-case.js';
import { RefreshSessionUseCase } from '../application/refresh-session.use-case.js';
import { RegisterUseCase } from '../application/register.use-case.js';
import { RequestPasswordResetUseCase } from '../application/request-password-reset.use-case.js';
import type { Session } from '../application/session.service.js';
import {
  ActivateAccountUseCase,
  ResetPasswordUseCase,
} from '../application/set-password.use-cases.js';
import { AllowedOriginGuard } from './allowed-origin.guard.js';
import {
  ActivateAccountDto,
  AuthResponseDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto.js';
import {
  REFRESH_COOKIE,
  refreshCookieOptions,
  SESSION_HTTP_SETTINGS,
  type SessionHttpSettings,
} from './session-http.js';

/** INSTRUCTIONS §13: login and recovery, per IP. Each route has its own counter. */
export const STRICT_RATE_LIMIT = { default: { ttl: 60_000, limit: 5 } };

/** Every recovery request takes this long, so sending an email does not show in the time. */
export const FORGOT_PASSWORD_RESPONSE_MS = 2000;

const errorBody = { type: ErrorResponseDto };

@ApiTags('auth')
@ApiTooManyRequestsResponse(errorBody)
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly registerUser: RegisterUseCase,
    private readonly loginUser: LoginUseCase,
    private readonly refreshSession: RefreshSessionUseCase,
    private readonly logoutUser: LogoutUseCase,
    private readonly getMe: GetMeUseCase,
    private readonly requestPasswordReset: RequestPasswordResetUseCase,
    private readonly resetUserPassword: ResetPasswordUseCase,
    private readonly activateAccount: ActivateAccountUseCase,
    @Inject(SESSION_HTTP_SETTINGS)
    private readonly http: SessionHttpSettings,
  ) {}

  @Public()
  @Post('register')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create a student account and start its session' })
  @ApiCreatedResponse({ type: AuthResponseDto })
  @ApiBadRequestResponse({
    ...errorBody,
    description: 'VALIDATION_ERROR or GUARDIAN_DECLARATION_REQUIRED',
  })
  @ApiConflictResponse({ ...errorBody, description: 'EMAIL_TAKEN' })
  @ApiServiceUnavailableResponse({
    ...errorBody,
    description: 'TERMS_NOT_AVAILABLE',
  })
  async register(
    @Body() body: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const session = await this.registerUser.execute({
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      password: body.password,
      birthDate: body.birthDate,
      guardianDeclaration: body.guardianDeclaration ?? false,
    });
    return this.respond(session, response);
  }

  @Public()
  @Throttle(STRICT_RATE_LIMIT)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Start a session' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiBadRequestResponse(errorBody)
  @ApiUnauthorizedResponse({ ...errorBody, description: 'INVALID_CREDENTIALS' })
  @ApiForbiddenResponse({
    ...errorBody,
    description: 'ACCOUNT_SUSPENDED or ACCOUNT_BANNED',
  })
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    return this.respond(await this.loginUser.execute(body), response);
  }

  @Public()
  @UseGuards(AllowedOriginGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Exchange the session cookie for new tokens' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ ...errorBody, description: 'There is no session' })
  @ApiForbiddenResponse({
    ...errorBody,
    description: 'ORIGIN_NOT_ALLOWED, ACCOUNT_SUSPENDED or ACCOUNT_BANNED',
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponseDto> {
    const session = await this.refreshSession.execute(readCookie(request));
    return this.respond(session, response);
  }

  @Public()
  @UseGuards(AllowedOriginGuard)
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth(REFRESH_COOKIE)
  @ApiOperation({ summary: 'Close this session. Works without one too' })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({ ...errorBody, description: 'ORIGIN_NOT_ALLOWED' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.logoutUser.current(readCookie(request));
    this.clearCookie(response);
  }

  @Authenticated()
  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Close every session of the account' })
  @ApiNoContentResponse()
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.logoutUser.everywhere(user.id);
    this.clearCookie(response);
  }

  @Authenticated()
  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'The account of the session' })
  @ApiOkResponse({ type: MeDto })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeDto> {
    return this.getMe.execute(user.id);
  }

  @Public()
  @Throttle(STRICT_RATE_LIMIT)
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Ask for a recovery link. Answers the same for any email',
  })
  @ApiAcceptedResponse()
  @ApiBadRequestResponse(errorBody)
  async forgotPassword(@Body() body: ForgotPasswordDto): Promise<void> {
    // Not awaited: neither the time nor a failure may reveal that the account exists.
    this.requestPasswordReset.execute(body.email).catch((error: unknown) => {
      this.logger.error(
        'Password recovery failed',
        error instanceof Error ? error.stack : undefined,
      );
    });
    await delay(FORGOT_PASSWORD_RESPONSE_MS);
  }

  @Public()
  @Throttle(STRICT_RATE_LIMIT)
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Set a new password and close every session' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    ...errorBody,
    description: 'VALIDATION_ERROR or INVALID_OR_EXPIRED_LINK',
  })
  async resetPassword(@Body() body: ResetPasswordDto): Promise<void> {
    await this.resetUserPassword.execute(body);
  }

  @Public()
  @Throttle(STRICT_RATE_LIMIT)
  @Post('activate')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Set the first password and accept the terms' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    ...errorBody,
    description: 'VALIDATION_ERROR or INVALID_OR_EXPIRED_LINK',
  })
  @ApiServiceUnavailableResponse({
    ...errorBody,
    description: 'TERMS_NOT_AVAILABLE',
  })
  async activate(@Body() body: ActivateAccountDto): Promise<void> {
    await this.activateAccount.execute(body);
  }

  private respond(session: Session, response: Response): AuthResponseDto {
    response.cookie(
      REFRESH_COOKIE,
      session.refreshToken,
      refreshCookieOptions(this.http),
    );
    return { accessToken: session.accessToken, user: session.user };
  }

  private clearCookie(response: Response): void {
    // The browser only removes it if path, sameSite and secure match.
    response.clearCookie(REFRESH_COOKIE, refreshCookieOptions(this.http));
  }
}

function readCookie(request: Request): string | undefined {
  const cookies = request.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' ? value : undefined;
}
