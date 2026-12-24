import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CLOCK } from './domain/clock.port.js';
import { PASSWORD_HASHER } from './domain/password-hasher.port.js';
import { TRANSACTION_RUNNER } from './domain/transaction-runner.port.js';
import { Argon2PasswordHasher } from './infrastructure/argon2-password-hasher.js';
import { SystemClock } from './infrastructure/system-clock.js';
import { TypeormUnitOfWork } from './infrastructure/typeorm-unit-of-work.js';

@Module({
  providers: [
    {
      provide: TypeormUnitOfWork,
      useFactory: (dataSource: DataSource) => new TypeormUnitOfWork(dataSource),
      inject: [DataSource],
    },
    { provide: TRANSACTION_RUNNER, useExisting: TypeormUnitOfWork },
    { provide: CLOCK, useFactory: () => new SystemClock() },
    { provide: PASSWORD_HASHER, useFactory: () => new Argon2PasswordHasher() },
  ],
  exports: [TypeormUnitOfWork, TRANSACTION_RUNNER, CLOCK, PASSWORD_HASHER],
})
export class SharedModule {}
