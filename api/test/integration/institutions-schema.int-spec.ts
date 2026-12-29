import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TypeormInstitutionRepository } from '../../src/modules/institutions/infrastructure/typeorm-institution.repository.js';
import {
  generatePublicCode,
  PublicCodeTakenError,
} from '../../src/shared/domain/public-code.js';
import { TypeormUnitOfWork } from '../../src/shared/infrastructure/typeorm-unit-of-work.js';
import { connectToMigratedDatabase, disconnect } from './test-database.js';

/** What the database refuses even if the code is wrong. */
describe('institutions schema', () => {
  let db: DataSource;
  let institutionId: string;

  const insert = async (sql: string, values: unknown[]): Promise<string> => {
    const rows: { id: string }[] = await db.query(sql, values);
    return rows[0]?.id ?? '';
  };
  const institution = (email = 'info@school.edu') =>
    insert(
      'INSERT INTO institutions (code, name, contact_email) VALUES ($1, $2, $3) RETURNING id',
      [generatePublicCode('INS'), 'Colegio', email],
    );
  const user = () =>
    insert(
      'INSERT INTO users (user_code, first_name, email) VALUES ($1, $2, $3) RETURNING id',
      [generatePublicCode('KIN'), 'Ana', `${randomUUID()}@example.com`],
    );
  const membership = (
    userId: string,
    status = 'ACTIVE',
    endedAt: string | null = null,
  ) =>
    insert(
      `INSERT INTO institution_memberships (institution_id, user_id, role, status, joined_at, ended_at)
       VALUES ($1, $2, 'TEACHER', $3, '2026-01-10', $4) RETURNING id`,
      [institutionId, userId, status, endedAt],
    );

  beforeAll(async () => {
    db = await connectToMigratedDatabase();
    institutionId = await institution();
  });
  afterAll(async () => {
    await disconnect(db);
  });

  it('accepts one membership per person and institution', async () => {
    const id = await user();
    await membership(id);
    await expect(membership(id, 'REMOVED', '2026-02-01')).rejects.toThrow(
      'UQ_institution_memberships_institution_id_user_id',
    );
  });

  it.each([
    ['ACTIVE', '2026-02-01', 'CHK_institution_memberships_status'],
    ['REMOVED', null, 'CHK_institution_memberships_status'],
    ['REMOVED', '2026-01-09', 'CHK_institution_memberships_dates'],
  ])('rejects %s that ended on %s', async (status, endedAt, constraint) => {
    await expect(membership(await user(), status, endedAt)).rejects.toThrow(
      constraint,
    );
  });

  it('rejects a contact email with capital letters', async () => {
    await expect(institution('Info@school.edu')).rejects.toThrow(
      'CHK_institutions_contact_email_lowercase',
    );
  });

  it('keeps people and institutions that have memberships', async () => {
    const id = await user();
    await membership(id);
    await expect(
      db.query('DELETE FROM users WHERE id = $1', [id]),
    ).rejects.toThrow('FK_institution_memberships_user_id');
    await expect(
      db.query('DELETE FROM institutions WHERE id = $1', [institutionId]),
    ).rejects.toThrow('FK_institution_memberships_institution_id');
  });

  it('supports the composite keys of stage 5: no link between two institutions (DEC-61)', async () => {
    const membershipId = await membership(await user());
    const other = await institution();
    await db.query(`CREATE TABLE probe (
      membership_id uuid, institution_id uuid,
      CONSTRAINT probe_same_institution FOREIGN KEY (membership_id, institution_id)
        REFERENCES institution_memberships (id, institution_id))`);
    const link = (id: string) =>
      db.query('INSERT INTO probe VALUES ($1, $2)', [membershipId, id]);
    await link(institutionId);
    await expect(link(other)).rejects.toThrow('probe_same_institution');
    await db.query('DROP TABLE probe');
  });

  it('reports a duplicate code and leaves the transaction usable', async () => {
    const unitOfWork = new TypeormUnitOfWork(db);
    const institutions = new TypeormInstitutionRepository(unitOfWork);
    const input = {
      code: generatePublicCode('INS'),
      name: 'Uno',
      contactEmail: 'uno@school.edu',
    };
    await unitOfWork.run(async () => {
      await institutions.create(input);
      await expect(institutions.create(input)).rejects.toThrow(
        PublicCodeTakenError,
      );
      const next = { ...input, code: generatePublicCode('INS') };
      expect(await institutions.create(next)).toMatchObject(next);
    });
  });
});
