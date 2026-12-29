import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UploadService } from '../../shared/application/upload.service.js';
import { CLOCK, type Clock } from '../../shared/domain/clock.port.js';
import {
  FILE_STORAGE,
  type FileStorage,
} from '../../shared/domain/file-storage.port.js';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../shared/domain/transaction-runner.port.js';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AuditService } from '../audit/application/audit.service.js';
import { AuditModule } from '../audit/audit.module.js';
import {
  CONTENT_PROGRESS_REPOSITORY,
  type ContentProgressRepository,
} from '../progress/domain/content-progress.repository.js';
import { ProgressPersistenceModule } from '../progress/progress-persistence.module.js';
import { CatalogService } from './application/catalog.service.js';
import { CheckContentFilesUseCase } from './application/check-content-files.use-case.js';
import { ContentAdministrationService } from './application/content-administration.service.js';
import { ContentFilesService } from './application/content-files.service.js';
import { DictionaryService } from './application/dictionary.service.js';
import { ImportContentUseCase } from './application/import-content.use-case.js';
import { LoadCatalogUseCase } from './application/load-catalog.use-case.js';
import {
  CATALOG_REPOSITORY,
  type CatalogRepository,
} from './domain/catalog.repository.js';
import {
  CONTENT_REPOSITORY,
  type ContentRepository,
} from './domain/content.repository.js';
import { CategoryOrmEntity } from './infrastructure/category.orm-entity.js';
import { ContentComponentOrmEntity } from './infrastructure/content-component.orm-entity.js';
import { ContentOrmEntity } from './infrastructure/content.orm-entity.js';
import { LevelOrmEntity } from './infrastructure/level.orm-entity.js';
import { TypeormCatalogRepository } from './infrastructure/typeorm-catalog.repository.js';
import { TypeormContentRepository } from './infrastructure/typeorm-content.repository.js';
import { AdminContentController } from './presentation/admin-content.controller.js';
import { ContentController } from './presentation/content.controller.js';

@Module({
  imports: [
    SharedModule,
    AuditModule,
    ProgressPersistenceModule,
    TypeOrmModule.forFeature([
      LevelOrmEntity,
      CategoryOrmEntity,
      ContentOrmEntity,
      ContentComponentOrmEntity,
    ]),
  ],
  controllers: [ContentController, AdminContentController],
  providers: [
    {
      provide: CATALOG_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): CatalogRepository =>
        new TypeormCatalogRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: CONTENT_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): ContentRepository =>
        new TypeormContentRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: ContentFilesService,
      useFactory: (uploads: UploadService, storage: FileStorage) =>
        new ContentFilesService(uploads, storage),
      inject: [UploadService, FILE_STORAGE],
    },
    {
      provide: CatalogService,
      useFactory: (
        catalog: CatalogRepository,
        audit: AuditService,
        transactions: TransactionRunner,
      ) => new CatalogService(catalog, audit, transactions),
      inject: [CATALOG_REPOSITORY, AuditService, TRANSACTION_RUNNER],
    },
    {
      provide: ContentAdministrationService,
      useFactory: (
        contents: ContentRepository,
        catalog: CatalogRepository,
        files: ContentFilesService,
        audit: AuditService,
        transactions: TransactionRunner,
        clock: Clock,
      ) =>
        new ContentAdministrationService(
          contents,
          catalog,
          files,
          audit,
          transactions,
          clock,
        ),
      inject: [
        CONTENT_REPOSITORY,
        CATALOG_REPOSITORY,
        ContentFilesService,
        AuditService,
        TRANSACTION_RUNNER,
        CLOCK,
      ],
    },
    {
      provide: DictionaryService,
      useFactory: (
        contents: ContentRepository,
        progress: ContentProgressRepository,
        storage: FileStorage,
        clock: Clock,
      ) => new DictionaryService(contents, progress, storage, clock),
      inject: [
        CONTENT_REPOSITORY,
        CONTENT_PROGRESS_REPOSITORY,
        FILE_STORAGE,
        CLOCK,
      ],
    },
    {
      provide: LoadCatalogUseCase,
      useFactory: (
        catalog: CatalogRepository,
        contents: ContentRepository,
        transactions: TransactionRunner,
      ) => new LoadCatalogUseCase(catalog, contents, transactions),
      inject: [CATALOG_REPOSITORY, CONTENT_REPOSITORY, TRANSACTION_RUNNER],
    },
    {
      provide: CheckContentFilesUseCase,
      useFactory: (contents: ContentRepository, storage: FileStorage) =>
        new CheckContentFilesUseCase(contents, storage),
      inject: [CONTENT_REPOSITORY, FILE_STORAGE],
    },
    {
      provide: ImportContentUseCase,
      useFactory: (
        contents: ContentRepository,
        catalog: CatalogRepository,
        files: ContentFilesService,
        administration: ContentAdministrationService,
        storage: FileStorage,
      ) =>
        new ImportContentUseCase(
          contents,
          catalog,
          files,
          administration,
          storage,
        ),
      inject: [
        CONTENT_REPOSITORY,
        CATALOG_REPOSITORY,
        ContentFilesService,
        ContentAdministrationService,
        FILE_STORAGE,
      ],
    },
  ],
})
export class ContentModule {}
