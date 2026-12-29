import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  type EnvironmentVariables,
  validateEnvironment,
} from './config/environment.js';
import { buildDatabaseOptions } from './database/database-options.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AuthGuard } from './modules/auth/presentation/auth.guard.js';
import { ClassroomsModule } from './modules/classrooms/classrooms.module.js';
import { ContentModule } from './modules/content/content.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { InstitutionsModule } from './modules/institutions/institutions.module.js';
import { InstitutionGuard } from './modules/institutions/presentation/institution.guard.js';
import { LegalModule } from './modules/legal/legal.module.js';
import { UsersModule } from './modules/users/users.module.js';

export const GENERAL_RATE_LIMIT = { ttl: 60_000, limit: 100 };

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnvironment,
      // Tests control the environment explicitly; a developer's .env must not leak in.
      ignoreEnvFile: process.env.NODE_ENV === 'test',
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        ...buildDatabaseOptions({
          url: config.get('DATABASE_URL', { infer: true }),
          ssl: config.get('DATABASE_SSL', { infer: true }),
        }),
        autoLoadEntities: true,
      }),
    }),
    // In-memory counters, not shared between instances: accepted for the MVP (R-06).
    ThrottlerModule.forRoot([{ name: 'default', ...GENERAL_RATE_LIMIT }]),
    HealthModule,
    UsersModule,
    AuthModule,
    LegalModule,
    AuditModule,
    InstitutionsModule,
    ClassroomsModule,
    ContentModule,
  ],
  // In this order: repeated attempts are stopped before touching the database.
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_GUARD, useExisting: InstitutionGuard },
  ],
})
export class AppModule {}
