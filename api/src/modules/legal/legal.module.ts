import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CLOCK, type Clock } from '../../shared/domain/clock.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../shared/domain/transaction-runner.port.js';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AuditService } from '../audit/application/audit.service.js';
import { AuditModule } from '../audit/audit.module.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from '../users/domain/user.repository.js';
import { UsersPersistenceModule } from '../users/users-persistence.module.js';
import { CameraConsentUseCase } from './application/camera-consent.use-case.js';
import { ListCurrentDocumentsUseCase } from './application/list-current-documents.use-case.js';
import { LoadLegalDocumentsUseCase } from './application/load-legal-documents.use-case.js';
import { ConsentService } from './application/consent.service.js';
import {
  LEGAL_CONSENT_REPOSITORY,
  type LegalConsentRepository,
} from './domain/legal-consent.repository.js';
import {
  LEGAL_DOCUMENT_REPOSITORY,
  type LegalDocumentRepository,
} from './domain/legal-document.repository.js';
import { LegalConsentOrmEntity } from './infrastructure/legal-consent.orm-entity.js';
import { LegalDocumentOrmEntity } from './infrastructure/legal-document.orm-entity.js';
import { TypeormLegalConsentRepository } from './infrastructure/typeorm-legal-consent.repository.js';
import { TypeormLegalDocumentRepository } from './infrastructure/typeorm-legal-document.repository.js';
import { ConsentsController } from './presentation/consents.controller.js';
import { LegalController } from './presentation/legal.controller.js';

@Module({
  imports: [
    SharedModule,
    AuditModule,
    UsersPersistenceModule,
    TypeOrmModule.forFeature([LegalDocumentOrmEntity, LegalConsentOrmEntity]),
  ],
  controllers: [LegalController, ConsentsController],
  providers: [
    {
      provide: LEGAL_DOCUMENT_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): LegalDocumentRepository =>
        new TypeormLegalDocumentRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: LEGAL_CONSENT_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): LegalConsentRepository =>
        new TypeormLegalConsentRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: LoadLegalDocumentsUseCase,
      useFactory: (documents: LegalDocumentRepository, clock: Clock) =>
        new LoadLegalDocumentsUseCase(documents, clock),
      inject: [LEGAL_DOCUMENT_REPOSITORY, CLOCK],
    },
    {
      provide: CameraConsentUseCase,
      useFactory: (
        users: UserRepository,
        documents: LegalDocumentRepository,
        consents: LegalConsentRepository,
        consentService: ConsentService,
        audit: AuditService,
        transactions: TransactionRunner,
        clock: Clock,
      ) =>
        new CameraConsentUseCase(
          users,
          documents,
          consents,
          consentService,
          audit,
          transactions,
          clock,
        ),
      inject: [
        USER_REPOSITORY,
        LEGAL_DOCUMENT_REPOSITORY,
        LEGAL_CONSENT_REPOSITORY,
        ConsentService,
        AuditService,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
    {
      provide: ListCurrentDocumentsUseCase,
      useFactory: (documents: LegalDocumentRepository) =>
        new ListCurrentDocumentsUseCase(documents),
      inject: [LEGAL_DOCUMENT_REPOSITORY],
    },
    {
      provide: ConsentService,
      useFactory: (
        documents: LegalDocumentRepository,
        consents: LegalConsentRepository,
        audit: AuditService,
        clock: Clock,
      ) => new ConsentService(documents, consents, audit, clock),
      inject: [
        LEGAL_DOCUMENT_REPOSITORY,
        LEGAL_CONSENT_REPOSITORY,
        AuditService,
        CLOCK,
      ],
    },
  ],
  exports: [
    LEGAL_DOCUMENT_REPOSITORY,
    LEGAL_CONSENT_REPOSITORY,
    LoadLegalDocumentsUseCase,
    ConsentService,
  ],
})
export class LegalModule {}
