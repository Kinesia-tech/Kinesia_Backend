import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TypeormUnitOfWork } from '../../shared/infrastructure/typeorm-unit-of-work.js';
import { SharedModule } from '../../shared/shared.module.js';
import { AuditService } from './application/audit.service.js';
import { AUDIT_LOG, type AuditLogPort } from './domain/audit-log.port.js';
import { AuditLogOrmEntity } from './infrastructure/audit-log.orm-entity.js';
import { TypeormAuditLogAdapter } from './infrastructure/typeorm-audit-log.adapter.js';

@Module({
  imports: [SharedModule, TypeOrmModule.forFeature([AuditLogOrmEntity])],
  providers: [
    {
      provide: AUDIT_LOG,
      useFactory: (unitOfWork: TypeormUnitOfWork): AuditLogPort =>
        new TypeormAuditLogAdapter(unitOfWork),
      inject: [TypeormUnitOfWork],
    },
    {
      provide: AuditService,
      useFactory: (auditLog: AuditLogPort) => new AuditService(auditLog),
      inject: [AUDIT_LOG],
    },
  ],
  exports: [AuditService],
})
export class AuditModule {}
