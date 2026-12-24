import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import {
  PASSWORD_TOKEN_REPOSITORY,
  type PasswordTokenRepository,
} from './domain/password-token.repository.js';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from './domain/refresh-token.repository.js';
import { PasswordTokenOrmEntity } from './infrastructure/password-token.orm-entity.js';
import { RefreshTokenOrmEntity } from './infrastructure/refresh-token.orm-entity.js';
import { TypeormPasswordTokenRepository } from './infrastructure/typeorm-password-token.repository.js';
import { TypeormRefreshTokenRepository } from './infrastructure/typeorm-refresh-token.repository.js';

/** Only the ports, so `users` can close sessions without a circular import. */
@Module({
  imports: [
    SharedModule,
    TypeOrmModule.forFeature([RefreshTokenOrmEntity, PasswordTokenOrmEntity]),
  ],
  providers: [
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
  ],
  exports: [REFRESH_TOKEN_REPOSITORY, PASSWORD_TOKEN_REPOSITORY],
})
export class AuthPersistenceModule {}
