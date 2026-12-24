/** `<entity>.<event>`, for example `institution.suspended`. */
export type AuditAction = `${string}.${string}`;

export interface AuditEntry {
  /** Null when the system acted on its own. */
  actorUserId: string | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  institutionId: string | null;
  metadata: Record<string, unknown>;
}

export const REDACTED = '[REDACTED]';
const SENSITIVE_KEY = /password|token|secret|cookie|authorization|api_?key/i;

/** Hides credentials that a caller included by mistake, at any depth. */
export function redactSensitive(
  metadata: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(metadata).map(([key, value]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : redactValue(value),
    ]),
  );
}

function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactValue);
  // Dates and other class instances keep their own JSON form.
  if (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  ) {
    return redactSensitive(value as Record<string, unknown>);
  }
  return value;
}
