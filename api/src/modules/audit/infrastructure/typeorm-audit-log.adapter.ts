import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { AuditEntry } from '../domain/audit-entry.js';
import type { AuditLogPort } from '../domain/audit-log.port.js';
import { AuditLogOrmEntity } from './audit-log.orm-entity.js';

export class TypeormAuditLogAdapter implements AuditLogPort {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  async append(entry: AuditEntry): Promise<void> {
    const rows = this.unitOfWork.manager.getRepository(AuditLogOrmEntity);
    await insertRow(rows, entry);
  }
}
