import type { Repository } from 'typeorm';
import { type PageRequest, toOffset } from '../../../shared/domain/page.js';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import { toLikeTerm } from '../../../shared/infrastructure/like-term.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { Classroom } from '../domain/classroom.js';
import { type Enrollment, EnrollmentStatus } from '../domain/enrollment.js';
import type {
  ClassroomStudent,
  EnrollmentRepository,
} from '../domain/enrollment.repository.js';
import { ClassroomEnrollmentOrmEntity } from './classroom-enrollment.orm-entity.js';
import { toEnrollment } from './classroom.mappers.js';

const ACTIVE = EnrollmentStatus.Active;

const STUDENTS = `
  FROM classroom_enrollments e
  JOIN institution_memberships m ON m.id = e.membership_id
  JOIN users u ON u.id = m.user_id
  WHERE e.classroom_id = $1 AND e.status = 'ACTIVE'
    AND ($2::text IS NULL OR u.user_code ILIKE $2
      OR concat_ws(' ', u.first_name, u.last_name) ILIKE $2)`;

export class TypeormEnrollmentRepository implements EnrollmentRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<ClassroomEnrollmentOrmEntity> {
    return this.unitOfWork.manager.getRepository(ClassroomEnrollmentOrmEntity);
  }

  async find(
    classroomId: string,
    membershipId: string,
  ): Promise<Enrollment | null> {
    const row = await this.rows.findOneBy({ classroomId, membershipId });
    return row && toEnrollment(row);
  }

  async findActiveById(
    classroomId: string,
    enrollmentId: string,
  ): Promise<Enrollment | null> {
    const row = await this.rows.findOneBy({
      id: enrollmentId,
      classroomId,
      status: ACTIVE,
    });
    return row && toEnrollment(row);
  }

  countActiveOfClassroom(classroomId: string): Promise<number> {
    return this.rows.countBy({ classroomId, status: ACTIVE });
  }

  countActiveOfMembership(membershipId: string): Promise<number> {
    return this.rows.countBy({ membershipId, status: ACTIVE });
  }

  async create(
    classroom: Pick<Classroom, 'id' | 'institutionId'>,
    membershipId: string,
    enrolledAt: Date,
  ): Promise<Enrollment> {
    return toEnrollment(
      await insertRow(this.rows, {
        classroomId: classroom.id,
        institutionId: classroom.institutionId,
        membershipId,
        enrolledAt,
      }),
    );
  }

  async reactivate(id: string, enrolledAt: Date): Promise<void> {
    await this.rows.update(
      { id },
      { status: ACTIVE, enrolledAt, endedAt: null },
    );
  }

  async end(id: string, endedAt: Date): Promise<void> {
    await this.rows.update(
      { id, status: ACTIVE },
      { status: EnrollmentStatus.Removed, endedAt },
    );
  }

  async searchStudents(
    classroomId: string,
    search: string | undefined,
    page: PageRequest,
  ): Promise<{ items: ClassroomStudent[]; total: number }> {
    const { skip, take } = toOffset(page);
    const values = [classroomId, search ? toLikeTerm(search) : null];
    const { manager } = this.unitOfWork;
    const [count] = await manager.query<{ total: number }[]>(
      `SELECT count(*)::int AS total ${STUDENTS}`,
      values,
    );
    const items = await manager.query<ClassroomStudent[]>(
      `SELECT e.id AS "enrollmentId", e.membership_id AS "membershipId",
         u.user_code AS "userCode", u.first_name AS "firstName", u.last_name AS "lastName",
         e.enrolled_at AS "enrolledAt"
       ${STUDENTS}
       ORDER BY u.first_name, u.last_name, e.id LIMIT $3 OFFSET $4`,
      [...values, take, skip],
    );
    return { items, total: count?.total ?? 0 };
  }
}
