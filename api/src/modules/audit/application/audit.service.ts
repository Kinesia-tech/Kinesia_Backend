import { type AuditEntry, redactSensitive } from '../domain/audit-entry.js';
import type { AuditLogPort } from '../domain/audit-log.port.js';

export type AuditRecord = Omit<AuditEntry, 'institutionId' | 'metadata'> &
  Partial<Pick<AuditEntry, 'institutionId' | 'metadata'>>;

/**
 * Used by other modules. Call it inside the same TransactionRunner.run as the action,
 * so an action that rolls back leaves no entry.
 */
export class AuditService {
  constructor(private readonly auditLog: AuditLogPort) {}

  record(record: AuditRecord): Promise<void> {
    return this.auditLog.append({
      ...record,
      institutionId: record.institutionId ?? null,
      metadata: redactSensitive(record.metadata ?? {}),
    });
  }
}
