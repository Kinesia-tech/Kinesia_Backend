import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CheckHealthUseCase } from './application/check-health.use-case.js';
import {
  DATABASE_HEALTH,
  type DatabaseHealthPort,
} from './domain/database-health.port.js';
import { TypeormDatabaseHealthAdapter } from './infrastructure/typeorm-database-health.adapter.js';
import { HealthController } from './presentation/health.controller.js';

// Wiring lives here, outside the layers, so domain and application stay framework-free (DEC-40).
@Module({
  controllers: [HealthController],
  providers: [
    {
      provide: DATABASE_HEALTH,
      useFactory: (dataSource: DataSource): DatabaseHealthPort =>
        new TypeormDatabaseHealthAdapter(dataSource),
      inject: [DataSource],
    },
    {
      provide: CheckHealthUseCase,
      useFactory: (database: DatabaseHealthPort) =>
        new CheckHealthUseCase(database),
      inject: [DATABASE_HEALTH],
    },
  ],
})
export class HealthModule {}
