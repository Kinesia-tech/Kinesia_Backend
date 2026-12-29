import { Module } from '@nestjs/common';
import { ImageUploadService } from '../../shared/application/image-upload.service.js';
import { CLOCK, type Clock } from '../../shared/domain/clock.port.js';
import {
  FILE_STORAGE,
  type FileStorage,
} from '../../shared/domain/file-storage.port.js';
import {
  PASSWORD_HASHER,
  type PasswordHasher,
} from '../../shared/domain/password-hasher.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../shared/domain/transaction-runner.port.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AuditService } from '../audit/application/audit.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { AuthPersistenceModule } from '../auth/auth-persistence.module.js';
import {
  PASSWORD_TOKEN_REPOSITORY,
  type PasswordTokenRepository,
} from '../auth/domain/password-token.repository.js';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from '../auth/domain/refresh-token.repository.js';
import { MembershipService } from '../institutions/application/membership.service.js';
import { MembershipsModule } from '../institutions/memberships.module.js';
import {
  LEGAL_CONSENT_REPOSITORY,
  type LegalConsentRepository,
} from '../legal/domain/legal-consent.repository.js';
import {
  LEGAL_DOCUMENT_REPOSITORY,
  type LegalDocumentRepository,
} from '../legal/domain/legal-document.repository.js';
import { LegalModule } from '../legal/legal.module.js';
import { AccountService } from './application/account.service.js';
import { EnsureAdminUseCase } from './application/ensure-admin.use-case.js';
import { GetMyProfileUseCase } from './application/get-my-profile.use-case.js';
import { ListUsersUseCase } from './application/list-users.use-case.js';
import { UpdateProfileUseCase } from './application/update-profile.use-case.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from './domain/user.repository.js';
import { AdminUsersController } from './presentation/admin-users.controller.js';
import { ProfileController } from './presentation/profile.controller.js';
import { UsersPersistenceModule } from './users-persistence.module.js';

@Module({
  imports: [
    SharedModule,
    UsersPersistenceModule,
    AuthPersistenceModule,
    LegalModule,
    AuditModule,
    MembershipsModule,
  ],
  controllers: [ProfileController, AdminUsersController],
  providers: [
    {
      provide: EnsureAdminUseCase,
      useFactory: (users: UserRepository, passwordHasher: PasswordHasher) =>
        new EnsureAdminUseCase(users, passwordHasher),
      inject: [USER_REPOSITORY, PASSWORD_HASHER],
    },
    {
      provide: GetMyProfileUseCase,
      useFactory: (
        documents: LegalDocumentRepository,
        consents: LegalConsentRepository,
        storage: FileStorage,
        memberships: MembershipService,
      ) => new GetMyProfileUseCase(documents, consents, storage, memberships),
      inject: [
        LEGAL_DOCUMENT_REPOSITORY,
        LEGAL_CONSENT_REPOSITORY,
        FILE_STORAGE,
        MembershipService,
      ],
    },
    {
      provide: UpdateProfileUseCase,
      useFactory: (
        users: UserRepository,
        images: ImageUploadService,
        storage: FileStorage,
        transactions: TransactionRunner,
        profiles: GetMyProfileUseCase,
      ) =>
        new UpdateProfileUseCase(
          users,
          images,
          storage,
          transactions,
          profiles,
        ),
      inject: [
        USER_REPOSITORY,
        ImageUploadService,
        FILE_STORAGE,
        TRANSACTION_RUNNER,
        GetMyProfileUseCase,
      ],
    },
    {
      provide: ListUsersUseCase,
      useFactory: (users: UserRepository) => new ListUsersUseCase(users),
      inject: [USER_REPOSITORY],
    },
    {
      provide: AccountService,
      useFactory: (
        users: UserRepository,
        refreshTokens: RefreshTokenRepository,
        passwordTokens: PasswordTokenRepository,
        memberships: MembershipService,
        audit: AuditService,
        hasher: PasswordHasher,
        transactions: TransactionRunner,
        clock: Clock,
      ) =>
        new AccountService(
          users,
          refreshTokens,
          passwordTokens,
          memberships,
          audit,
          hasher,
          transactions,
          clock,
        ),
      inject: [
        USER_REPOSITORY,
        REFRESH_TOKEN_REPOSITORY,
        PASSWORD_TOKEN_REPOSITORY,
        MembershipService,
        AuditService,
        PASSWORD_HASHER,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
  ],
  exports: [UsersPersistenceModule, EnsureAdminUseCase, GetMyProfileUseCase],
})
export class UsersModule {}
