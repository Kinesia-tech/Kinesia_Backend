import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditService } from '../../src/modules/audit/application/audit.service.js';
import { TypeormAuditLogAdapter } from '../../src/modules/audit/infrastructure/typeorm-audit-log.adapter.js';
import { PasswordTokenPurpose } from '../../src/modules/auth/domain/password-token.js';
import { TypeormPasswordTokenRepository } from '../../src/modules/auth/infrastructure/typeorm-password-token.repository.js';
import { TypeormRefreshTokenRepository } from '../../src/modules/auth/infrastructure/typeorm-refresh-token.repository.js';
import { ConsentAcceptedAs } from '../../src/modules/legal/domain/legal-consent.js';
import { LegalDocumentType } from '../../src/modules/legal/domain/legal-document.js';
import { TypeormLegalConsentRepository } from '../../src/modules/legal/infrastructure/typeorm-legal-consent.repository.js';
import { TypeormLegalDocumentRepository } from '../../src/modules/legal/infrastructure/typeorm-legal-document.repository.js';
import {
  EmailTakenError,
  type NewUser,
  PlatformRole,
  UserStatus,
} from '../../src/modules/users/domain/user.js';
import { TypeormUserRepository } from '../../src/modules/users/infrastructure/typeorm-user.repository.js';
import {
  generatePublicCode,
  PublicCodeTakenError,
} from '../../src/shared/domain/public-code.js';
import { TypeormUnitOfWork } from '../../src/shared/infrastructure/typeorm-unit-of-work.js';
import { connectToMigratedDatabase, disconnect } from './test-database.js';

const newUser = (changes: Partial<NewUser> = {}): NewUser => ({
  userCode: generatePublicCode('KIN'),
  firstName: 'Ana',
  lastName: 'Pérez',
  email: `${randomUUID()}@example.com`,
  passwordHash: null,
  birthDate: '2013-05-20',
  platformRole: PlatformRole.User,
  ...changes,
});
const hash = (character: string) => character.repeat(64);
const inOneHour = () => new Date(Date.now() + 3_600_000);

describe('identity repositories against PostgreSQL', () => {
  let dataSource: DataSource;
  let unitOfWork: TypeormUnitOfWork;
  let users: TypeormUserRepository;

  const count = async (table: string): Promise<number> => {
    const rows: { n: number }[] = await dataSource.query(
      `SELECT count(*)::int AS n FROM "${table}"`,
    );
    return rows[0]?.n ?? -1;
  };

  beforeAll(async () => {
    dataSource = await connectToMigratedDatabase();
    unitOfWork = new TypeormUnitOfWork(dataSource);
    users = new TypeormUserRepository(unitOfWork);
  });

  afterAll(async () => {
    await disconnect(dataSource);
  });

  describe('users', () => {
    it('stores and reads a user, with the email in lowercase', async () => {
      const created = await users.create(
        newUser({ email: ' Ana.Perez@Example.com ' }),
      );
      expect(created).toMatchObject({
        email: 'ana.perez@example.com',
        birthDate: '2013-05-20',
        status: UserStatus.Active,
        phone: null,
        deletedAt: null,
      });
      expect(await users.findById(created.id)).toEqual(created);
      expect(await users.findByEmail('ANA.PEREZ@example.com')).toEqual(created);
      expect(await users.findById(randomUUID())).toBeNull();
    });

    it('rejects a repeated email with different case', async () => {
      await users.create(newUser({ email: 'case@example.com' }));
      await expect(
        users.create(newUser({ email: 'CASE@Example.com' })),
      ).rejects.toThrow(EmailTakenError);
    });

    it('the database itself rejects an email that is not lowercase', async () => {
      await expect(
        dataSource.query(
          `INSERT INTO users (user_code, first_name, email) VALUES ('KIN-RAWSQL', 'Ana', 'CASE@example.com')`,
        ),
      ).rejects.toThrow('CHK_users_email_lowercase');
    });

    it('never overwrites an existing user when the input carries its id', async () => {
      const existing = await users.create(newUser());
      const withId = { ...newUser({ firstName: 'Otra' }), id: existing.id };
      await expect(users.create(withId)).rejects.toThrow('PK_users');
      expect(await users.findById(existing.id)).toEqual(existing);
    });

    it('reports a repeated code without breaking an outer transaction', async () => {
      const { userCode } = await users.create(newUser());
      const saved = await unitOfWork.run(async () => {
        await expect(users.create(newUser({ userCode }))).rejects.toThrow(
          PublicCodeTakenError,
        );
        return users.create(newUser());
      });
      expect(await users.findById(saved.id)).toEqual(saved);
    });
  });

  it('stores tokens by hash and rejects a repeated one', async () => {
    const { id: userId } = await users.create(newUser());
    const refreshTokens = new TypeormRefreshTokenRepository(unitOfWork);
    const passwordTokens = new TypeormPasswordTokenRepository(unitOfWork);

    const refresh = await refreshTokens.create({
      userId,
      tokenHash: hash('a'),
      familyId: randomUUID(),
      expiresAt: inOneHour(),
    });
    expect(refresh).toMatchObject({ rotatedAt: null, revokedAt: null });
    expect(await refreshTokens.findByTokenHash(hash('a'))).toEqual(refresh);
    await expect(
      refreshTokens.create({
        userId,
        tokenHash: hash('a'),
        familyId: randomUUID(),
        expiresAt: inOneHour(),
      }),
    ).rejects.toThrow('UQ_refresh_tokens_token_hash');

    const reset = await passwordTokens.create({
      userId,
      purpose: PasswordTokenPurpose.Reset,
      tokenHash: hash('b'),
      expiresAt: inOneHour(),
    });
    expect(reset.usedAt).toBeNull();
    expect(await passwordTokens.findByTokenHash(hash('b'))).toEqual(reset);
    expect(await passwordTokens.findByTokenHash(hash('c'))).toBeNull();
  });

  it('keeps published documents fixed and allows one active consent each', async () => {
    const documents = new TypeormLegalDocumentRepository(unitOfWork);
    const consents = new TypeormLegalConsentRepository(unitOfWork);
    const type = LegalDocumentType.Camera;
    const draft = { type, title: 'Aviso', body: 'Texto' };

    expect(await documents.findCurrent(type)).toBeNull();
    const pending = await documents.create({ ...draft, version: '1.0' }, null);
    expect(await documents.findCurrent(type)).toBeNull();

    const change = {
      title: 'Aviso',
      body: 'Texto final',
      publishedAt: new Date('2026-12-01T00:00:00Z'),
    };
    expect(await documents.updateUnpublished(pending.id, change)).toBe(true);
    expect(
      await documents.updateUnpublished(pending.id, { ...change, body: 'X' }),
    ).toBe(false);
    expect((await documents.findCurrent(type))?.body).toBe('Texto final');

    const newer = await documents.create(
      { ...draft, version: '1.1' },
      new Date('2026-12-02T00:00:00Z'),
    );
    expect(await documents.findCurrent(type)).toEqual(newer);

    const { id: userId } = await users.create(newUser());
    const consent = {
      userId,
      documentId: newer.id,
      acceptedAs: ConsentAcceptedAs.LegalGuardian,
      acceptedAt: new Date(),
    };
    const accepted = await consents.create(consent);
    expect(await consents.findActive(userId, newer.id)).toEqual(accepted);
    await expect(consents.create(consent)).rejects.toThrow(
      'UQ_legal_consents_active',
    );

    await dataSource.query(
      'UPDATE legal_consents SET revoked_at = now() WHERE id = $1',
      [accepted.id],
    );
    expect(await consents.findActive(userId, newer.id)).toBeNull();
    await consents.create(consent);
  });

  describe('audit log', () => {
    const entry = () => ({
      actorUserId: null,
      action: 'user.suspended' as const,
      entityType: 'user',
      entityId: randomUUID(),
    });
    const audit = () =>
      new AuditService(new TypeormAuditLogAdapter(unitOfWork));

    it('stores entries with redacted metadata', async () => {
      const record = { ...entry(), metadata: { reason: 'x', token: 'abc' } };
      await audit().record(record);
      const rows: unknown[] = await dataSource.query(
        'SELECT action, metadata FROM audit_logs WHERE entity_id = $1',
        [record.entityId],
      );
      expect(rows).toEqual([
        {
          action: 'user.suspended',
          metadata: { reason: 'x', token: '[REDACTED]' },
        },
      ]);
    });

    it.each([
      ['UPDATE', `UPDATE audit_logs SET action = 'x.y'`],
      ['DELETE', 'DELETE FROM audit_logs'],
      ['TRUNCATE', 'TRUNCATE audit_logs'],
    ])('the database rejects %s', async (operation, sql) => {
      await audit().record(entry());
      const before = await count('audit_logs');
      await expect(dataSource.query(sql)).rejects.toThrow(
        `append only: ${operation} is not allowed`,
      );
      expect(await count('audit_logs')).toBe(before);
    });

    it('rolls back together with the action it describes', async () => {
      const before = [await count('users'), await count('audit_logs')];
      await expect(
        unitOfWork.run(async () => {
          const user = await users.create(newUser());
          await audit().record({ ...entry(), entityId: user.id });
          throw new Error('action failed');
        }),
      ).rejects.toThrow('action failed');
      expect([await count('users'), await count('audit_logs')]).toEqual(before);
    });
  });
});
