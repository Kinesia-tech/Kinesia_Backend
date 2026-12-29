import type { PageRequest } from '../../../shared/domain/page.js';
import type { Classroom } from './classroom.js';
import type { Enrollment } from './enrollment.js';

export const ENROLLMENT_REPOSITORY = Symbol('ENROLLMENT_REPOSITORY');

/** No email, phone or birth date (DEC-64). */
export interface ClassroomStudent {
  enrollmentId: string;
  membershipId: string;
  userCode: string;
  firstName: string;
  lastName: string | null;
  enrolledAt: Date;
}

export interface EnrollmentRepository {
  /** Active or ended. */
  find(classroomId: string, membershipId: string): Promise<Enrollment | null>;
  findActiveById(
    classroomId: string,
    enrollmentId: string,
  ): Promise<Enrollment | null>;
  countActiveOfClassroom(classroomId: string): Promise<number>;
  countActiveOfMembership(membershipId: string): Promise<number>;
  create(
    classroom: Pick<Classroom, 'id' | 'institutionId'>,
    membershipId: string,
    enrolledAt: Date,
  ): Promise<Enrollment>;
  reactivate(id: string, enrolledAt: Date): Promise<void>;
  end(id: string, endedAt: Date): Promise<void>;
  /** Active ones, by name. */
  searchStudents(
    classroomId: string,
    search: string | undefined,
    page: PageRequest,
  ): Promise<{ items: ClassroomStudent[]; total: number }>;
}
