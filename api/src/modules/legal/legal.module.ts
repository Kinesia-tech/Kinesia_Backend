import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CLOCK, type Clock } from '../../shared/domain/clock.port.js';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import { LoadLegalDocumentsUseCase } from './application/load-legal-documents.use-case.js';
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

@Module({
  imports: [
    SharedModule,
    TypeOrmModule.forFeature([LegalDocumentOrmEntity, LegalConsentOrmEntity]),
  ],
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
  ],
  exports: [
    LEGAL_DOCUMENT_REPOSITORY,
    LEGAL_CONSENT_REPOSITORY,
    LoadLegalDocumentsUseCase,
  ],
})
export class LegalModule {}
