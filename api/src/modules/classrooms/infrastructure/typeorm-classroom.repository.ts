import { IsNull, type Repository } from 'typeorm';
import { type PageRequest, toOffset } from '../../../shared/domain/page.js';
import { PublicCodeTakenError } from '../../../shared/domain/public-code.js';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import { toLikeTerm } from '../../../shared/infrastructure/like-term.js';
import { isUniqueViolation } from '../../../shared/infrastructure/postgres-errors.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import {
  type Classroom,
  type ClassroomChanges,
  ClassroomStatus,
  type NewClassroom,
} from '../domain/classroom.js';
import type {
  ClassroomFilters,
  ClassroomOverview,
  ClassroomRepository,
  ClassroomTeacher,
  MyClassroom,
} from '../domain/classroom.repository.js';
import { ClassroomTeacherOrmEntity } from './classroom-teacher.orm-entity.js';
import { toClassroom } from './classroom.mappers.js';
import {
  CLASSROOMS_CODE_UNIQUE,
  ClassroomOrmEntity,
} from './classroom.orm-entity.js';

/** Counts next to each classroom, so a page needs no query per classroom. */
const OVERVIEW = `
  SELECT c.id, c.institution_id AS "institutionId", c.code, c.name, c.description, c.status,
    c.created_at AS "createdAt",
    (SELECT count(*)::int FROM classroom_enrollments e
      WHERE e.classroom_id = c.id AND e.status = 'ACTIVE') AS "studentCount",
    (SELECT count(*)::int FROM classroom_requests r
      WHERE r.classroom_id = c.id AND r.status = 'PENDING') AS "pendingRequestCount"
  FROM classrooms c`;

const FILTERS = `
  WHERE c.institution_id = $1
    AND ($2::uuid IS NULL OR EXISTS (
      SELECT 1 FROM classroom_teachers t
      WHERE t.classroom_id = c.id AND t.membership_id = $2 AND t.removed_at IS NULL))
    AND ($3::public.classroom_status IS NULL OR c.status = $3)
    AND ($4::text IS NULL OR c.name ILIKE $4 OR c.code ILIKE $4)`;

// Tables of other modules are read by name (DEC-67).
export class TypeormClassroomRepository implements ClassroomRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<ClassroomOrmEntity> {
    return this.unitOfWork.manager.getRepository(ClassroomOrmEntity);
  }

  private get teachers(): Repository<ClassroomTeacherOrmEntity> {
    return this.unitOfWork.manager.getRepository(ClassroomTeacherOrmEntity);
  }

  private query<T>(sql: string, values: unknown[]): Promise<T[]> {
    return this.unitOfWork.manager.query(sql, values);
  }

  async create(classroom: NewClassroom): Promise<Classroom> {
    try {
      // The savepoint keeps an outer transaction usable, so the caller can retry with another code.
      return await this.unitOfWork.run(async () =>
        toClassroom(await insertRow(this.rows, classroom)),
      );
    } catch (error) {
      if (isUniqueViolation(error, CLASSROOMS_CODE_UNIQUE)) {
        throw new PublicCodeTakenError(classroom.code);
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Classroom | null> {
    const row = await this.rows.findOneBy({ id });
    return row && toClassroom(row);
  }

  async findByCode(code: string): Promise<Classroom | null> {
    const row = await this.rows.findOneBy({ code });
    return row && toClassroom(row);
  }

  async update(id: string, changes: ClassroomChanges): Promise<void> {
    const { name, description } = changes;
    // Listed one by one, so an extra property in the input can never reach another column.
    await this.rows.update({ id }, { name, description });
  }

  async archive(id: string): Promise<void> {
    await this.rows.update({ id }, { status: ClassroomStatus.Archived });
  }

  async getOverview(id: string): Promise<ClassroomOverview | null> {
    const rows = await this.query<Omit<ClassroomOverview, 'teachers'>>(
      `${OVERVIEW} WHERE c.id = $1`,
      [id],
    );
    return (await this.withTeachers(rows))[0] ?? null;
  }

  async search(
    filters: ClassroomFilters,
    page: PageRequest,
  ): Promise<{ items: ClassroomOverview[]; total: number }> {
    const { skip, take } = toOffset(page);
    const values = [
      filters.institutionId,
      filters.teacherMembershipId ?? null,
      filters.status ?? null,
      filters.search ? toLikeTerm(filters.search) : null,
    ];
    const [count] = await this.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM classrooms c ${FILTERS}`,
      values,
    );
    const rows = await this.query<Omit<ClassroomOverview, 'teachers'>>(
      `${OVERVIEW} ${FILTERS} ORDER BY c.created_at DESC, c.id LIMIT $5 OFFSET $6`,
      [...values, take, skip],
    );
    return { items: await this.withTeachers(rows), total: count?.total ?? 0 };
  }

  async listOfUser(userId: string): Promise<MyClassroom[]> {
    const rows = await this.query<Omit<MyClassroom, 'teachers'>>(
      `SELECT c.id, c.name, c.description, m.role,
         CASE WHEN m.role = 'TEACHER' THEN c.code END AS code,
         json_build_object('id', i.id, 'name', i.name) AS institution,
         EXISTS (SELECT 1 FROM classroom_requests r
           WHERE r.classroom_id = c.id AND r.user_id = m.user_id
             AND r.type = 'LEAVE' AND r.status = 'PENDING') AS "leaveRequested"
       FROM institution_memberships m
       JOIN institutions i ON i.id = m.institution_id AND i.status = 'ACTIVE'
       JOIN classrooms c ON c.institution_id = i.id AND c.status = 'ACTIVE'
       WHERE m.user_id = $1 AND m.status = 'ACTIVE' AND (
         EXISTS (SELECT 1 FROM classroom_teachers t
           WHERE t.classroom_id = c.id AND t.membership_id = m.id AND t.removed_at IS NULL)
         OR EXISTS (SELECT 1 FROM classroom_enrollments e
           WHERE e.classroom_id = c.id AND e.membership_id = m.id AND e.status = 'ACTIVE'))
       ORDER BY i.name, c.name, c.id`,
      [userId],
    );
    return (await this.withTeachers(rows)).map((row) => ({
      ...row,
      // Students see their names, not their codes.
      teachers: row.teachers.map(({ firstName, lastName }) => ({
        firstName,
        lastName,
      })),
    }));
  }

  async listTeacherIds(classroomId: string): Promise<string[]> {
    const rows = await this.teachers.findBy({
      classroomId,
      removedAt: IsNull(),
    });
    return rows.map((row) => row.membershipId);
  }

  async assignTeacher(
    classroom: Pick<Classroom, 'id' | 'institutionId'>,
    membershipId: string,
    at: Date,
  ): Promise<void> {
    await insertRow(this.teachers, {
      classroomId: classroom.id,
      institutionId: classroom.institutionId,
      membershipId,
      assignedAt: at,
    });
  }

  async removeTeacher(
    classroomId: string,
    membershipId: string,
    at: Date,
  ): Promise<void> {
    await this.teachers.update(
      { classroomId, membershipId, removedAt: IsNull() },
      { removedAt: at },
    );
  }

  private async withTeachers<T extends { id: string }>(
    rows: T[],
  ): Promise<(T & { teachers: ClassroomTeacher[] })[]> {
    if (rows.length === 0) return [];
    const teachers = await this.query<
      ClassroomTeacher & { classroomId: string }
    >(
      `SELECT t.classroom_id AS "classroomId", t.membership_id AS "membershipId",
         u.user_code AS "userCode", u.first_name AS "firstName", u.last_name AS "lastName"
       FROM classroom_teachers t
       JOIN institution_memberships m ON m.id = t.membership_id
       JOIN users u ON u.id = m.user_id
       WHERE t.removed_at IS NULL AND t.classroom_id = ANY($1::uuid[])
       ORDER BY u.first_name, u.last_name, t.membership_id`,
      [rows.map((row) => row.id)],
    );
    return rows.map((row) => ({
      ...row,
      teachers: teachers
        .filter((teacher) => teacher.classroomId === row.id)
        .map(({ membershipId, userCode, firstName, lastName }) => ({
          membershipId,
          userCode,
          firstName,
          lastName,
        })),
    }));
  }
}
