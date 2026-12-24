import { describe, expect, it, vi } from 'vitest';
import type { AuditLogPort } from '../domain/audit-log.port.js';
import { AuditService } from './audit.service.js';

const base = {
  actorUserId: null,
  action: 'user.suspended',
  entityType: 'user',
  entityId: 'f3b1c9de-0000-4000-8000-000000000001',
} as const;

function setup() {
  const append = vi.fn<AuditLogPort['append']>(() => Promise.resolve());
  return { service: new AuditService({ append }), append };
}

describe('AuditService', () => {
  it('fills the optional fields', async () => {
    const { service, append } = setup();
    await service.record(base);
    expect(append).toHaveBeenCalledWith({
      ...base,
      institutionId: null,
      metadata: {},
    });
  });

  it('redacts credentials at any depth and keeps the rest', async () => {
    const { service, append } = setup();
    const at = new Date('2026-12-23T00:00:00Z');
    await service.record({
      ...base,
      metadata: {
        reason: 'spam',
        at,
        nothing: null,
        newPassword: 'hunter2',
        request: { refreshToken: 'abc', items: [{ api_key: 'k', id: 7 }, 'x'] },
      },
    });
    expect(append.mock.calls[0]?.[0].metadata).toEqual({
      reason: 'spam',
      at,
      nothing: null,
      newPassword: '[REDACTED]',
      request: {
        refreshToken: '[REDACTED]',
        items: [{ api_key: '[REDACTED]', id: 7 }, 'x'],
      },
    });
  });
});
