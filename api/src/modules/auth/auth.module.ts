import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  type EnvironmentVariables,
  parseCorsOrigins,
} from '../../config/environment.js';
import { CLOCK, type Clock } from '../../shared/domain/clock.port.js';
import {
  EMAIL_SENDER,
  type EmailSender,
} from '../../shared/domain/email-sender.port.js';
import {
  PASSWORD_HASHER,
  type PasswordHasher,
} from '../../shared/domain/password-hasher.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../shared/domain/transaction-runner.port.js';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import { TermsService } from '../legal/application/terms.service.js';
import { LegalModule } from '../legal/legal.module.js';
import { GetMyProfileUseCase } from '../users/application/get-my-profile.use-case.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../users/domain/user.repository.js';
import { UsersModule } from '../users/users.module.js';
import { AuthenticateUseCase } from './application/authenticate.use-case.js';
import { GetMeUseCase } from './application/get-me.use-case.js';
import { LoginUseCase } from './application/login.use-case.js';
import { LogoutUseCase } from './application/logout.use-case.js';
import { PasswordLinkService } from './application/password-link.service.js';
import { RefreshSessionUseCase } from './application/refresh-session.use-case.js';
import { RegisterUseCase } from './application/register.use-case.js';
import { RequestPasswordResetUseCase } from './application/request-password-reset.use-case.js';
import { SessionService } from './application/session.service.js';
import {
  ActivateAccountUseCase,
  PasswordLinkRedeemer,
  ResetPasswordUseCase,
} from './application/set-password.use-cases.js';
import {
  ACCESS_TOKENS,
  type AccessTokenPort,
} from './domain/access-token.port.js';
import {
  PASSWORD_TOKEN_REPOSITORY,
  type PasswordTokenRepository,
} from './domain/password-token.repository.js';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from './domain/refresh-token.repository.js';
import { JwtAccessTokenAdapter } from './infrastructure/jwt-access-token.adapter.js';
import { PasswordTokenOrmEntity } from './infrastructure/password-token.orm-entity.js';
import { RefreshTokenOrmEntity } from './infrastructure/refresh-token.orm-entity.js';
import { TypeormPasswordTokenRepository } from './infrastructure/typeorm-password-token.repository.js';
import { TypeormRefreshTokenRepository } from './infrastructure/typeorm-refresh-token.repository.js';
import { AuthController } from './presentation/auth.controller.js';
import { AuthGuard } from './presentation/auth.guard.js';
import {
  SESSION_HTTP_SETTINGS,
  type SessionHttpSettings,
} from './presentation/session-http.js';

type Config = ConfigService<EnvironmentVariables, true>;

@Module({
  imports: [
    SharedModule,
    UsersModule,
    LegalModule,
    TypeOrmModule.forFeature([RefreshTokenOrmEntity, PasswordTokenOrmEntity]),
  ],
  controllers: [AuthController],
  providers: [
    AuthGuard,
    {
      provide: SESSION_HTTP_SETTINGS,
      useFactory: (config: Config): SessionHttpSettings => ({
        allowedOrigins: parseCorsOrigins(
          config.get('CORS_ORIGINS', { infer: true }),
        ),
        cookieSameSite: config.get('COOKIE_SAME_SITE', { infer: true }),
        cookieSecure: config.get('COOKIE_SECURE', { infer: true }),
      }),
      inject: [ConfigService],
    },
    {
      provide: REFRESH_TOKEN_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): RefreshTokenRepository =>
        new TypeormRefreshTokenRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: PASSWORD_TOKEN_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): PasswordTokenRepository =>
        new TypeormPasswordTokenRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: ACCESS_TOKENS,
      useFactory: (config: Config, clock: Clock): AccessTokenPort =>
        new JwtAccessTokenAdapter(
          config.get('JWT_ACCESS_SECRET', { infer: true }),
          clock,
        ),
      inject: [ConfigService, CLOCK],
    },
    {
      provide: SessionService,
      useFactory: (
        refreshTokens: RefreshTokenRepository,
        accessTokens: AccessTokenPort,
        profiles: GetMyProfileUseCase,
        clock: Clock,
      ) => new SessionService(refreshTokens, accessTokens, profiles, clock),
      inject: [
        REFRESH_TOKEN_REPOSITORY,
        ACCESS_TOKENS,
        GetMyProfileUseCase,
        CLOCK,
      ],
    },
    {
      provide: PasswordLinkService,
      useFactory: (
        tokens: PasswordTokenRepository,
        clock: Clock,
        config: Config,
      ) =>
        new PasswordLinkService(
          tokens,
          clock,
          config.get('FRONTEND_URL', { infer: true }),
        ),
      inject: [PASSWORD_TOKEN_REPOSITORY, CLOCK, ConfigService],
    },
    {
      provide: RegisterUseCase,
      useFactory: (
        users: UserRepository,
        terms: TermsService,
        sessions: SessionService,
        hasher: PasswordHasher,
        transactions: TransactionRunner,
        clock: Clock,
      ) =>
        new RegisterUseCase(
          users,
          terms,
          sessions,
          hasher,
          transactions,
          clock,
        ),
      inject: [
        USER_REPOSITORY,
        TermsService,
        SessionService,
        PASSWORD_HASHER,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
    {
      provide: LoginUseCase,
      useFactory: async (
        users: UserRepository,
        sessions: SessionService,
        hasher: PasswordHasher,
        transactions: TransactionRunner,
      ) =>
        new LoginUseCase(
          users,
          sessions,
          hasher,
          transactions,
          await hasher.hash(randomUUID()),
        ),
      inject: [
        USER_REPOSITORY,
        SessionService,
        PASSWORD_HASHER,
        TRANSACTION_RUNNER,
      ],
    },
    {
      provide: RefreshSessionUseCase,
      useFactory: (
        users: UserRepository,
        refreshTokens: RefreshTokenRepository,
        sessions: SessionService,
        transactions: TransactionRunner,
        clock: Clock,
      ) =>
        new RefreshSessionUseCase(
          users,
          refreshTokens,
          sessions,
          transactions,
          clock,
        ),
      inject: [
        USER_REPOSITORY,
        REFRESH_TOKEN_REPOSITORY,
        SessionService,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
    {
      provide: LogoutUseCase,
      useFactory: (
        users: UserRepository,
        refreshTokens: RefreshTokenRepository,
        transactions: TransactionRunner,
        clock: Clock,
      ) => new LogoutUseCase(users, refreshTokens, transactions, clock),
      inject: [
        USER_REPOSITORY,
        REFRESH_TOKEN_REPOSITORY,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
    {
      provide: AuthenticateUseCase,
      useFactory: (accessTokens: AccessTokenPort, users: UserRepository) =>
        new AuthenticateUseCase(accessTokens, users),
      inject: [ACCESS_TOKENS, USER_REPOSITORY],
    },
    {
      provide: GetMeUseCase,
      useFactory: (users: UserRepository, profiles: GetMyProfileUseCase) =>
        new GetMeUseCase(users, profiles),
      inject: [USER_REPOSITORY, GetMyProfileUseCase],
    },
    {
      provide: RequestPasswordResetUseCase,
      useFactory: (
        users: UserRepository,
        links: PasswordLinkService,
        emailSender: EmailSender,
      ) => new RequestPasswordResetUseCase(users, links, emailSender),
      inject: [USER_REPOSITORY, PasswordLinkService, EMAIL_SENDER],
    },
    {
      provide: PasswordLinkRedeemer,
      useFactory: (
        users: UserRepository,
        links: PasswordLinkService,
        refreshTokens: RefreshTokenRepository,
        hasher: PasswordHasher,
        transactions: TransactionRunner,
        clock: Clock,
      ) =>
        new PasswordLinkRedeemer(
          users,
          links,
          refreshTokens,
          hasher,
          transactions,
          clock,
        ),
      inject: [
        USER_REPOSITORY,
        PasswordLinkService,
        REFRESH_TOKEN_REPOSITORY,
        PASSWORD_HASHER,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
    {
      provide: ResetPasswordUseCase,
      useFactory: (redeemer: PasswordLinkRedeemer) =>
        new ResetPasswordUseCase(redeemer),
      inject: [PasswordLinkRedeemer],
    },
    {
      provide: ActivateAccountUseCase,
      useFactory: (redeemer: PasswordLinkRedeemer, terms: TermsService) =>
        new ActivateAccountUseCase(redeemer, terms),
      inject: [PasswordLinkRedeemer, TermsService],
    },
  ],
  exports: [AuthGuard, PasswordLinkService],
})
export class AuthModule {}
