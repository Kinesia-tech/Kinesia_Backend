import { Module } from '@nestjs/common';
import { ImageUploadService } from '../../shared/application/image-upload.service.js';
import {
  EMAIL_SENDER,
  type EmailSender,
} from '../../shared/domain/email-sender.port.js';
import {
  FILE_STORAGE,
  type FileStorage,
} from '../../shared/domain/file-storage.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../shared/domain/transaction-runner.port.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AuditService } from '../audit/application/audit.service.js';
import { AuditModule } from '../audit/audit.module.js';
import { PasswordLinkService } from '../auth/application/password-link.service.js';
import { AuthModule } from '../auth/auth.module.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../users/domain/user.repository.js';
import { UsersPersistenceModule } from '../users/users-persistence.module.js';
import { InstitutionAdministrationService } from './application/institution-administration.service.js';
import { InstitutionAdministratorsService } from './application/institution-administrators.service.js';
import { InstitutionProfileService } from './application/institution-profile.service.js';
import { MembershipService } from './application/membership.service.js';
import { TeacherService } from './application/teacher.service.js';
import {
  INSTITUTION_REPOSITORY,
  type InstitutionRepository,
} from './domain/institution.repository.js';
import {
  MEMBERSHIP_REPOSITORY,
  type MembershipRepository,
} from './domain/membership.repository.js';
import { MembershipsModule } from './memberships.module.js';
import { AdminInstitutionsController } from './presentation/admin-institutions.controller.js';
import { InstitutionGuard } from './presentation/institution.guard.js';
import { InstitutionsController } from './presentation/institutions.controller.js';

@Module({
  imports: [
    SharedModule,
    MembershipsModule,
    UsersPersistenceModule,
    AuthModule,
    AuditModule,
  ],
  controllers: [InstitutionsController, AdminInstitutionsController],
  providers: [
    InstitutionGuard,
    {
      provide: InstitutionProfileService,
      useFactory: (
        institutions: InstitutionRepository,
        memberships: MembershipRepository,
        images: ImageUploadService,
        storage: FileStorage,
        audit: AuditService,
        transactions: TransactionRunner,
      ) =>
        new InstitutionProfileService(
          institutions,
          memberships,
          images,
          storage,
          audit,
          transactions,
        ),
      inject: [
        INSTITUTION_REPOSITORY,
        MEMBERSHIP_REPOSITORY,
        ImageUploadService,
        FILE_STORAGE,
        AuditService,
        TRANSACTION_RUNNER,
      ],
    },
    {
      provide: TeacherService,
      useFactory: (
        institutions: InstitutionRepository,
        memberships: MembershipRepository,
        membershipService: MembershipService,
        users: UserRepository,
        emailSender: EmailSender,
        transactions: TransactionRunner,
      ) =>
        new TeacherService(
          institutions,
          memberships,
          membershipService,
          users,
          emailSender,
          transactions,
        ),
      inject: [
        INSTITUTION_REPOSITORY,
        MEMBERSHIP_REPOSITORY,
        MembershipService,
        USER_REPOSITORY,
        EMAIL_SENDER,
        TRANSACTION_RUNNER,
      ],
    },
    {
      provide: InstitutionAdministratorsService,
      useFactory: (
        institutions: InstitutionRepository,
        memberships: MembershipRepository,
        membershipService: MembershipService,
        users: UserRepository,
        links: PasswordLinkService,
        audit: AuditService,
        emailSender: EmailSender,
        transactions: TransactionRunner,
      ) =>
        new InstitutionAdministratorsService(
          institutions,
          memberships,
          membershipService,
          users,
          links,
          audit,
          emailSender,
          transactions,
        ),
      inject: [
        INSTITUTION_REPOSITORY,
        MEMBERSHIP_REPOSITORY,
        MembershipService,
        USER_REPOSITORY,
        PasswordLinkService,
        AuditService,
        EMAIL_SENDER,
        TRANSACTION_RUNNER,
      ],
    },
    {
      provide: InstitutionAdministrationService,
      useFactory: (
        institutions: InstitutionRepository,
        memberships: MembershipRepository,
        membershipService: MembershipService,
        administrators: InstitutionAdministratorsService,
        audit: AuditService,
        transactions: TransactionRunner,
      ) =>
        new InstitutionAdministrationService(
          institutions,
          memberships,
          membershipService,
          administrators,
          audit,
          transactions,
        ),
      inject: [
        INSTITUTION_REPOSITORY,
        MEMBERSHIP_REPOSITORY,
        MembershipService,
        InstitutionAdministratorsService,
        AuditService,
        TRANSACTION_RUNNER,
      ],
    },
  ],
  exports: [InstitutionGuard],
})
export class InstitutionsModule {}
