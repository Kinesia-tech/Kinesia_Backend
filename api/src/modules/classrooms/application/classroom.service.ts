import type { Clock } from '../../../shared/domain/clock.port.js';
import { InvalidFieldError } from '../../../shared/domain/domain-error.js';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import {
  createPage,
  type Page,
  type PageRequest,
} from '../../../shared/domain/page.js';
import { createWithPublicCode } from '../../../shared/domain/public-code.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { AuditAction } from '../../audit/domain/audit-entry.js';
import type {
  Actor,
  InstitutionAccessService,
} from '../../institutions/application/institution-access.service.js';
import type { InstitutionRepository } from '../../institutions/domain/institution.repository.js';
import type { MembershipRepository } from '../../institutions/domain/membership.repository.js';
import {
  type Classroom,
  ClassroomArchivedError,
  type ClassroomChanges,
  ClassroomHasStudentsError,
  ClassroomNotFoundError,
  ClassroomStatus,
} from '../domain/classroom.js';
import type {
  ClassroomFilters,
  ClassroomOverview,
  ClassroomRepository,
  MyClassroom,
} from '../domain/classroom.repository.js';
import type { ClassroomRequestRepository } from '../domain/classroom-request.repository.js';
import { EnrollmentNotFoundError } from '../domain/enrollment.js';
import type {
  ClassroomStudent,
  EnrollmentRepository,
} from '../domain/enrollment.repository.js';
import type {
  ClassroomAccessLevel,
  ClassroomAccessService,
} from './classroom-access.service.js';
import type { EnrollmentService } from './enrollment.service.js';

const STAFF_ROLES = [MembershipRole.InstitutionAdmin, MembershipRole.Teacher];

export class ClassroomService {
  constructor(
    private readonly classrooms: ClassroomRepository,
    private readonly enrollments: EnrollmentRepository,
    private readonly requests: ClassroomRequestRepository,
    private readonly institutions: InstitutionRepository,
    private readonly memberships: MembershipRepository,
    private readonly institutionAccess: InstitutionAccessService,
    private readonly access: ClassroomAccessService,
    private readonly enrollmentService: EnrollmentService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  /** A teacher who creates it teaches it. Otherwise it starts without teachers. */
  create(
    actor: Actor,
    institutionId: string,
    input: { name: string; description: string | null },
  ): Promise<ClassroomOverview> {
    return this.transactions.run(async () => {
      await this.institutions.lockByIds([institutionId]);
      // Checked while holding the institution: the teacher may be leaving it right now.
      const membership = await this.institutionAccess.authorize(
        actor,
        institutionId,
        STAFF_ROLES,
      );
      const classroom = await createWithPublicCode('CLS', (code) =>
        this.classrooms.create({
          ...input,
          code,
          institutionId,
          createdBy: actor.id,
        }),
      );
      await this.record(actor.id, 'classroom.created', classroom, {});
      if (membership?.role === MembershipRole.Teacher) {
        await this.classrooms.assignTeacher(
          classroom,
          membership.id,
          this.clock.now(),
        );
      }
      return this.get(classroom.id);
    });
  }

  /** A teacher gets only the classrooms they teach now. */
  async list(
    actor: Actor,
    filters: Pick<ClassroomFilters, 'institutionId' | 'status' | 'search'>,
    page: PageRequest,
  ): Promise<Page<ClassroomOverview>> {
    const membership = await this.institutionAccess.authorize(
      actor,
      filters.institutionId,
      STAFF_ROLES,
    );
    const { items, total } = await this.classrooms.search(
      {
        ...filters,
        teacherMembershipId:
          membership?.role === MembershipRole.Teacher
            ? membership.id
            : undefined,
      },
      page,
    );
    return createPage(items, total, page);
  }

  async get(classroomId: string): Promise<ClassroomOverview> {
    const overview = await this.classrooms.getOverview(classroomId);
    if (!overview) throw new ClassroomNotFoundError();
    return overview;
  }

  listMine(userId: string): Promise<MyClassroom[]> {
    return this.classrooms.listOfUser(userId);
  }

  async listStudents(
    classroomId: string,
    search: string | undefined,
    page: PageRequest,
  ): Promise<Page<ClassroomStudent>> {
    const { items, total } = await this.enrollments.searchStudents(
      classroomId,
      search,
      page,
    );
    return createPage(items, total, page);
  }

  update(
    actor: Actor,
    classroomId: string,
    changes: ClassroomChanges,
  ): Promise<ClassroomOverview> {
    return this.transactions.run(async () => {
      const classroom = await this.lockActive(actor, classroomId, 'STAFF');
      const fields = (['name', 'description'] as const).filter(
        (field) =>
          changes[field] !== undefined && changes[field] !== classroom[field],
      );
      if (fields.length > 0) {
        await this.classrooms.update(classroomId, changes);
        await this.record(actor.id, 'classroom.updated', classroom, { fields });
      }
      return this.get(classroomId);
    });
  }

  /** There is no way back. Its pending requests are cancelled. */
  async archive(actor: Actor, classroomId: string): Promise<void> {
    await this.transactions.run(async () => {
      const classroom = await this.lock(actor, classroomId, 'STAFF');
      if (classroom.status === ClassroomStatus.Archived) return;
      if ((await this.enrollments.countActiveOfClassroom(classroomId)) > 0) {
        throw new ClassroomHasStudentsError();
      }
      const cancelledRequests = await this.requests.cancelPendingOfClassroom(
        classroomId,
        actor.id,
        this.clock.now(),
      );
      await this.classrooms.archive(classroomId);
      await this.record(actor.id, 'classroom.archived', classroom, {
        cancelledRequests,
      });
    });
  }

  /** Replaces the whole list. It may be empty. */
  setTeachers(
    actor: Actor,
    classroomId: string,
    membershipIds: string[],
  ): Promise<ClassroomOverview> {
    return this.transactions.run(async () => {
      const classroom = await this.lockActive(actor, classroomId, 'MANAGERS');
      const teachers = await this.memberships.listActiveByRole(
        classroom.institutionId,
        MembershipRole.Teacher,
      );
      const allowed = new Set(teachers.map((membership) => membership.id));
      if (!membershipIds.every((id) => allowed.has(id))) {
        throw new InvalidFieldError(
          'membershipIds',
          'Todas las personas deben ser docentes de este colegio.',
        );
      }
      const current = await this.classrooms.listTeacherIds(classroomId);
      const added = membershipIds.filter((id) => !current.includes(id));
      const removed = current.filter((id) => !membershipIds.includes(id));
      const now = this.clock.now();
      for (const id of removed) {
        await this.classrooms.removeTeacher(classroomId, id, now);
      }
      for (const id of added) {
        await this.classrooms.assignTeacher(classroom, id, now);
      }
      if (added.length + removed.length > 0) {
        await this.record(actor.id, 'classroom.teachers_changed', classroom, {
          added,
          removed,
        });
      }
      return this.get(classroomId);
    });
  }

  async removeStudent(
    actor: Actor,
    classroomId: string,
    enrollmentId: string,
  ): Promise<void> {
    await this.transactions.run(async () => {
      await this.lock(actor, classroomId, 'STAFF');
      const enrollment = await this.enrollments.findActiveById(
        classroomId,
        enrollmentId,
      );
      if (!enrollment) throw new EnrollmentNotFoundError();
      await this.enrollmentService.leave(
        actor.id,
        enrollment,
        'STUDENT_REMOVED',
      );
    });
  }

  /**
   * Changes in the classrooms of an institution run one at a time, by holding its row. The access
   * is checked again after waiting, because the teacher may have lost the classroom.
   */
  private async lock(
    actor: Actor,
    classroomId: string,
    level: ClassroomAccessLevel,
  ): Promise<Classroom> {
    const { institutionId } = await this.access.authorize(
      actor,
      classroomId,
      level,
    );
    await this.institutions.lockByIds([institutionId]);
    return this.access.authorize(actor, classroomId, level);
  }

  private async lockActive(
    actor: Actor,
    classroomId: string,
    level: ClassroomAccessLevel,
  ): Promise<Classroom> {
    const classroom = await this.lock(actor, classroomId, level);
    if (classroom.status === ClassroomStatus.Archived) {
      throw new ClassroomArchivedError();
    }
    return classroom;
  }

  private record(
    actorUserId: string,
    action: AuditAction,
    classroom: Classroom,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record({
      actorUserId,
      action,
      entityType: 'classroom',
      entityId: classroom.id,
      institutionId: classroom.institutionId,
      metadata,
    });
  }
}
