import { IsNull } from 'typeorm';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { ClassroomLinks } from '../domain/classroom-links.port.js';
import type { ClassroomRequestType } from '../domain/classroom-request.js';
import { EnrollmentStatus } from '../domain/enrollment.js';
import { ClassroomEnrollmentOrmEntity } from './classroom-enrollment.orm-entity.js';
import { ClassroomTeacherOrmEntity } from './classroom-teacher.orm-entity.js';

export class TypeormClassroomLinksAdapter implements ClassroomLinks {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  async endAllOfMembership(
    membershipId: string,
    at: Date,
  ): Promise<{ taught: string[]; studied: string[] }> {
    const { manager } = this.unitOfWork;
    const teachers = manager.getRepository(ClassroomTeacherOrmEntity);
    const enrollments = manager.getRepository(ClassroomEnrollmentOrmEntity);
    const teaches = { membershipId, removedAt: IsNull() };
    const studies = { membershipId, status: EnrollmentStatus.Active };
    const taught = await teachers.findBy(teaches);
    const studied = await enrollments.findBy(studies);
    await teachers.update(teaches, { removedAt: at });
    await enrollments.update(studies, {
      status: EnrollmentStatus.Removed,
      endedAt: at,
    });
    return {
      taught: taught.map((row) => row.classroomId),
      studied: studied.map((row) => row.classroomId),
    };
  }

  async cancelPendingRequests(
    filter: {
      userId: string;
      institutionId?: string;
      type?: ClassroomRequestType;
    },
    cancelledBy: string,
    at: Date,
  ): Promise<void> {
    await this.unitOfWork.manager.query(
      `UPDATE classroom_requests r
       SET status = 'CANCELLED', resolved_by = $1, resolved_at = $2, updated_at = now()
       FROM classrooms c
       WHERE c.id = r.classroom_id AND r.status = 'PENDING' AND r.user_id = $3
         AND ($4::uuid IS NULL OR c.institution_id = $4)
         AND ($5::public.classroom_request_type IS NULL OR r.type = $5)`,
      [
        cancelledBy,
        at,
        filter.userId,
        filter.institutionId ?? null,
        filter.type ?? null,
      ],
    );
  }
}
