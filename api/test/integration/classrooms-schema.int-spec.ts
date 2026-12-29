import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TypeormClassroomRepository } from '../../src/modules/classrooms/infrastructure/typeorm-classroom.repository.js';
import {
  generatePublicCode,
  PublicCodeTakenError,
} from '../../src/shared/domain/public-code.js';
import { TypeormUnitOfWork } from '../../src/shared/infrastructure/typeorm-unit-of-work.js';
import { connectToMigratedDatabase, disconnect } from './test-database.js';

/** What the database refuses even if the code is wrong. */
describe('classrooms schema', () => {
  let db: DataSource;
  let one: { id: string; classroom: string };
  let two: { id: string; classroom: string };
  let creator: string;

  const insert = async (
    table: string,
    values: Record<string, unknown>,
  ): Promise<string> => {
    const names = Object.keys(values);
    const rows: { id: string }[] = await db.query(
      `INSERT INTO ${table} (${names.join(', ')})
       VALUES (${names.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
      Object.values(values),
    );
    return rows[0]?.id ?? '';
  };
  const user = () =>
    insert('users', {
      user_code: generatePublicCode('KIN'),
      first_name: 'Ana',
      email: `${randomUUID()}@example.com`,
    });
  const institution = async () => {
    const id = await insert('institutions', {
      code: generatePublicCode('INS'),
      name: 'Colegio',
      contact_email: 'info@school.edu',
    });
    const classroom = await insert('classrooms', {
      institution_id: id,
      code: generatePublicCode('CLS'),
      name: '5A',
      created_by: creator,
    });
    return { id, classroom };
  };
  const membership = async (institutionId: string, role: string) =>
    insert('institution_memberships', {
      institution_id: institutionId,
      user_id: await user(),
      role,
      joined_at: '2026-01-10',
    });

  beforeAll(async () => {
    db = await connectToMigratedDatabase();
    creator = await user();
    one = await institution();
    two = await institution();
  });
  afterAll(async () => {
    await disconnect(db);
  });

  it.each([
    ['classroom_teachers', 'TEACHER', 'assigned_at'],
    ['classroom_enrollments', 'STUDENT', 'enrolled_at'],
  ])(
    '%s never joins two institutions (DEC-61)',
    async (table, role, startedAt) => {
      const membershipId = await membership(one.id, role);
      const link = (classroom: string, institutionId: string) =>
        insert(table, {
          classroom_id: classroom,
          membership_id: membershipId,
          institution_id: institutionId,
          [startedAt]: '2026-01-10',
        });
      // Whatever institution the row claims, one of the two keys fails.
      await expect(link(two.classroom, one.id)).rejects.toThrow(
        `FK_${table}_classroom`,
      );
      await expect(link(two.classroom, two.id)).rejects.toThrow(
        `FK_${table}_membership`,
      );
      await link(one.classroom, one.id);
      await expect(link(one.classroom, one.id)).rejects.toThrow('UQ_');
    },
  );

  it('a teacher can come back, with one active row', async () => {
    const values = {
      classroom_id: one.classroom,
      membership_id: await membership(one.id, 'TEACHER'),
      institution_id: one.id,
      assigned_at: '2026-01-10',
    };
    await insert('classroom_teachers', { ...values, removed_at: '2026-02-01' });
    await insert('classroom_teachers', values);
    await expect(insert('classroom_teachers', values)).rejects.toThrow(
      'UQ_classroom_teachers_active',
    );
    await expect(
      insert('classroom_teachers', { ...values, removed_at: '2026-01-01' }),
    ).rejects.toThrow('CHK_classroom_teachers_dates');
  });

  it.each([
    ['ACTIVE', '2026-02-01', 'CHK_classroom_enrollments_status'],
    ['REMOVED', null, 'CHK_classroom_enrollments_status'],
    ['REMOVED', '2026-01-09', 'CHK_classroom_enrollments_dates'],
  ])(
    'rejects an enrollment %s that ended on %s',
    async (status, endedAt, constraint) => {
      await expect(
        insert('classroom_enrollments', {
          classroom_id: one.classroom,
          membership_id: await membership(one.id, 'STUDENT'),
          institution_id: one.id,
          enrolled_at: '2026-01-10',
          status,
          ended_at: endedAt,
        }),
      ).rejects.toThrow(constraint);
    },
  );

  it('keeps one pending request of each type, and any number of answered ones', async () => {
    const userId = await user();
    const request = (type: string, changes: Record<string, unknown> = {}) =>
      insert('classroom_requests', {
        classroom_id: one.classroom,
        user_id: userId,
        type,
        ...changes,
      });
    const answered = {
      status: 'REJECTED',
      resolved_by: creator,
      resolved_at: '2026-02-01',
    };
    await request('JOIN', answered);
    await request('JOIN', answered);
    await request('JOIN');
    await request('LEAVE');
    await expect(request('JOIN')).rejects.toThrow(
      'UQ_classroom_requests_pending',
    );
    for (const changes of [
      { status: 'APPROVED' },
      { ...answered, resolved_by: null },
      { ...answered, status: 'PENDING' },
    ]) {
      await expect(request('JOIN', changes)).rejects.toThrow(
        'CHK_classroom_requests_resolution',
      );
    }
  });

  it('reports a duplicate code and leaves the transaction usable', async () => {
    const unitOfWork = new TypeormUnitOfWork(db);
    const classrooms = new TypeormClassroomRepository(unitOfWork);
    const input = {
      institutionId: one.id,
      code: generatePublicCode('CLS'),
      name: '5B',
      description: null,
      createdBy: creator,
    };
    await unitOfWork.run(async () => {
      await classrooms.create(input);
      await expect(classrooms.create(input)).rejects.toThrow(
        PublicCodeTakenError,
      );
      const next = { ...input, code: generatePublicCode('CLS') };
      expect(await classrooms.create(next)).toMatchObject(next);
    });
  });
});
