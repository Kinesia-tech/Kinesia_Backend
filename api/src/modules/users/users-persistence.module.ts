import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from './domain/user.repository.js';
import { TypeormUserRepository } from './infrastructure/typeorm-user.repository.js';
import { UserOrmEntity } from './infrastructure/user.orm-entity.js';

/** Only the port, so other modules can read accounts without a circular import. */
@Module({
  imports: [SharedModule, TypeOrmModule.forFeature([UserOrmEntity])],
  providers: [
    {
      provide: USER_REPOSITORY,
      useFactory: (unitOfWork: TypeormUnitOfWork): UserRepository =>
        new TypeormUserRepository(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
  ],
  exports: [USER_REPOSITORY],
})
export class UsersPersistenceModule {}
