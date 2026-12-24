import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  PASSWORD_HASHER,
  type PasswordHasher,
} from '../../shared/domain/password-hasher.port.js';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import {
  LEGAL_CONSENT_REPOSITORY,
  type LegalConsentRepository,
} from '../legal/domain/legal-consent.repository.js';
import {
  LEGAL_DOCUMENT_REPOSITORY,
  type LegalDocumentRepository,
} from '../legal/domain/legal-document.repository.js';
import { LegalModule } from '../legal/legal.module.js';
import { EnsureAdminUseCase } from './application/ensure-admin.use-case.js';
import { GetMyProfileUseCase } from './application/get-my-profile.use-case.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from './domain/user.repository.js';
import { TypeormUserRepository } from './infrastructure/typeorm-user.repository.js';
import { UserOrmEntity } from './infrastructure/user.orm-entity.js';

@Module({
  imports: [
    SharedModule,
    LegalModule,
    TypeOrmModule.forFeature([UserOrmEntity]),
  ],
  providers: [
    {
      provide: USER_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): UserRepository =>
        new TypeormUserRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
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
      ) => new GetMyProfileUseCase(documents, consents),
      inject: [LEGAL_DOCUMENT_REPOSITORY, LEGAL_CONSENT_REPOSITORY],
    },
  ],
  exports: [USER_REPOSITORY, EnsureAdminUseCase, GetMyProfileUseCase],
})
export class UsersModule {}
