import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import {
  CONTENT_PROGRESS_REPOSITORY,
  type ContentProgressRepository,
} from './domain/content-progress.repository.js';
import { TypeormContentProgressRepository } from './infrastructure/typeorm-content-progress.repository.js';
import { UserContentProgressOrmEntity } from './infrastructure/user-content-progress.orm-entity.js';

/** Only the port, so `content` can use it without a circular import. */
@Module({
  imports: [
    SharedModule,
    TypeOrmModule.forFeature([UserContentProgressOrmEntity]),
  ],
  providers: [
    {
      provide: CONTENT_PROGRESS_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): ContentProgressRepository =>
        new TypeormContentProgressRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
  ],
  exports: [CONTENT_PROGRESS_REPOSITORY],
})
export class ProgressPersistenceModule {}
