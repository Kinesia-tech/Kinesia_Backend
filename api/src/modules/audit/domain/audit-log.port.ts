import type { AuditEntry } from './audit-entry.js';

export const AUDIT_LOG = Symbol('AUDIT_LOG');

/** Append only: there is deliberately no way to edit or delete entries (DEC-47). */
export interface AuditLogPort {
  append(entry: AuditEntry): Promise<void>;
}
