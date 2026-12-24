import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  PASSWORD_HASHER,
  type PasswordHasher,
} from '../../shared/domain/password-hasher.port.js';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import { EnsureAdminUseCase } from './application/ensure-admin.use-case.js';
import {
  USER_REPOSITORY,
  type UserRepository,
} from './domain/user.repository.js';
import { TypeormUserRepository } from './infrastructure/typeorm-user.repository.js';
import { UserOrmEntity } from './infrastructure/user.orm-entity.js';

@Module({
  imports: [SharedModule, TypeOrmModule.forFeature([UserOrmEntity])],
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
  ],
  exports: [USER_REPOSITORY, EnsureAdminUseCase],
})
export class UsersModule {}
