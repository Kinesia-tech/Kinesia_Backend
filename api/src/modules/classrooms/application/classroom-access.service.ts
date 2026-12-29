import { MembershipRole } from '../../../shared/domain/membership-role.js';
import type {
  Actor,
  InstitutionAccessService,
} from '../../institutions/application/institution-access.service.js';
import { InstitutionNotFoundError } from '../../institutions/domain/institution.js';
import {
  InstitutionRoleRequiredError,
  type Membership,
} from '../../institutions/domain/membership.js';
import { type Classroom, ClassroomNotFoundError } from '../domain/classroom.js';
import type { ClassroomRepository } from '../domain/classroom.repository.js';
import type { EnrollmentRepository } from '../domain/enrollment.repository.js';
import { EnrollmentStatus } from '../domain/enrollment.js';

/** STAFF: its teachers and its institution. MANAGERS: only its institution (DEC-06). */
export type ClassroomAccessLevel = 'STAFF' | 'MANAGERS';

/** The only place that decides who manages a classroom. Read on every request (DEC-36). */
export class ClassroomAccessService {
  constructor(
    private readonly classrooms: ClassroomRepository,
    private readonly enrollments: EnrollmentRepository,
    private readonly institutionAccess: InstitutionAccessService,
  ) {}

  async authorize(
    actor: Actor,
    classroomId: string,
    level: ClassroomAccessLevel,
  ): Promise<Classroom> {
    const classroom = await this.classrooms.findById(classroomId);
    if (!classroom) throw new ClassroomNotFoundError();
    const membership = await this.enterInstitution(actor, classroom);
    // The general administrator needs no membership.
    if (!membership || membership.role === MembershipRole.InstitutionAdmin) {
      return classroom;
    }
    if (!(await this.belongs(membership, classroom.id))) {
      throw new ClassroomNotFoundError();
    }
    if (membership.role !== MembershipRole.Teacher || level === 'MANAGERS') {
      throw new InstitutionRoleRequiredError();
    }
    return classroom;
  }

  private async enterInstitution(
    actor: Actor,
    classroom: Classroom,
  ): Promise<Membership | null> {
    try {
      return await this.institutionAccess.authorize(
        actor,
        classroom.institutionId,
        Object.values(MembershipRole),
      );
    } catch (error) {
      // Word for word the answer for a classroom that does not exist.
      if (error instanceof InstitutionNotFoundError) {
        throw new ClassroomNotFoundError();
      }
      throw error;
    }
  }

  private async belongs(
    membership: Membership,
    classroomId: string,
  ): Promise<boolean> {
    if (membership.role === MembershipRole.Teacher) {
      const teachers = await this.classrooms.listTeacherIds(classroomId);
      return teachers.includes(membership.id);
    }
    const enrollment = await this.enrollments.find(classroomId, membership.id);
    return enrollment?.status === EnrollmentStatus.Active;
  }
}
