import type { Clock } from '../../../shared/domain/clock.port.js';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import {
  createPage,
  type Page,
  type PageRequest,
} from '../../../shared/domain/page.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { Actor } from '../../institutions/application/institution-access.service.js';
import {
  InstitutionStatus,
  InstitutionSuspendedError,
} from '../../institutions/domain/institution.js';
import type { InstitutionRepository } from '../../institutions/domain/institution.repository.js';
import { MembershipStatus } from '../../institutions/domain/membership.js';
import type { MembershipRepository } from '../../institutions/domain/membership.repository.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { UserStatus } from '../../users/domain/user.js';
import {
  type Classroom,
  ClassroomCodeNotFoundError,
  ClassroomNotFoundError,
  ClassroomStatus,
} from '../domain/classroom.js';
import type { ClassroomRepository } from '../domain/classroom.repository.js';
import {
  type ClassroomRequest,
  ClassroomRequestStatus,
  ClassroomRequestType,
  RequestAlreadyPendingError,
  RequestAlreadyResolvedError,
  RequesterNotActiveError,
  RequestNotFoundError,
  StaffCannotJoinError,
} from '../domain/classroom-request.js';
import type {
  ClassroomRequestRepository,
  MyRequest,
  RequestForReview,
} from '../domain/classroom-request.repository.js';
import {
  AlreadyEnrolledError,
  EnrollmentStatus,
} from '../domain/enrollment.js';
import type { EnrollmentRepository } from '../domain/enrollment.repository.js';
import type { ClassroomAccessService } from './classroom-access.service.js';
import type { EnrollmentService } from './enrollment.service.js';

/** Locks always go person first, then institution, like the rest of the application. */
export class ClassroomRequestService {
  constructor(
    private readonly classrooms: ClassroomRepository,
    private readonly enrollments: EnrollmentRepository,
    private readonly requests: ClassroomRequestRepository,
    private readonly institutions: InstitutionRepository,
    private readonly memberships: MembershipRepository,
    private readonly users: UserRepository,
    private readonly access: ClassroomAccessService,
    private readonly enrollmentService: EnrollmentService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  askToJoin(
    userId: string,
    code: string,
    message: string | null,
  ): Promise<MyRequest> {
    return this.transactions.run(async () => {
      await this.lockActivePerson(userId);
      const found = await this.classrooms.findByCode(code);
      if (!found) throw new ClassroomCodeNotFoundError();
      const [institution] = await this.institutions.lockByIds([
        found.institutionId,
      ]);
      // Read again while holding the institution: it may have just been archived.
      const classroom = await this.classrooms.findById(found.id);
      if (
        institution?.status !== InstitutionStatus.Active ||
        classroom?.status !== ClassroomStatus.Active
      ) {
        throw new ClassroomCodeNotFoundError();
      }
      const membership = await this.memberships.find(institution.id, userId);
      if (membership?.status === MembershipStatus.Active) {
        if (membership.role !== MembershipRole.Student) {
          throw new StaffCannotJoinError();
        }
        const enrollment = await this.enrollments.find(
          classroom.id,
          membership.id,
        );
        if (enrollment?.status === EnrollmentStatus.Active) {
          throw new AlreadyEnrolledError();
        }
      }
      return this.create(classroom, userId, ClassroomRequestType.Join, message);
    });
  }

  askToLeave(
    userId: string,
    classroomId: string,
    message: string | null,
  ): Promise<MyRequest> {
    return this.transactions.run(async () => {
      await this.lockActivePerson(userId);
      const classroom = await this.classrooms.findById(classroomId);
      if (!classroom) throw new ClassroomNotFoundError();
      const [institution] = await this.institutions.lockByIds([
        classroom.institutionId,
      ]);
      const membership = await this.memberships.find(
        classroom.institutionId,
        userId,
      );
      const enrollment =
        membership && (await this.enrollments.find(classroomId, membership.id));
      if (
        !institution ||
        institution.status === InstitutionStatus.Deleted ||
        enrollment?.status !== EnrollmentStatus.Active
      ) {
        throw new ClassroomNotFoundError();
      }
      if (institution.status === InstitutionStatus.Suspended) {
        throw new InstitutionSuspendedError();
      }
      return this.create(
        classroom,
        userId,
        ClassroomRequestType.Leave,
        message,
      );
    });
  }

  async cancel(userId: string, requestId: string): Promise<void> {
    const request = await this.requests.findById(requestId);
    if (request?.userId !== userId) throw new RequestNotFoundError();
    await this.resolve(request, ClassroomRequestStatus.Cancelled, userId);
  }

  async listMine(userId: string, page: PageRequest): Promise<Page<MyRequest>> {
    const { items, total } = await this.requests.searchOfUser(userId, page);
    return createPage(items, total, page);
  }

  async listOfClassroom(
    classroomId: string,
    status: ClassroomRequestStatus | undefined,
    page: PageRequest,
  ): Promise<Page<RequestForReview>> {
    const { items, total } = await this.requests.searchOfClassroom(
      classroomId,
      status,
      page,
    );
    return createPage(items, total, page);
  }

  approve(actor: Actor, requestId: string): Promise<RequestForReview> {
    return this.review(actor, requestId, ClassroomRequestStatus.Approved);
  }

  reject(actor: Actor, requestId: string): Promise<RequestForReview> {
    return this.review(actor, requestId, ClassroomRequestStatus.Rejected);
  }

  private async review(
    actor: Actor,
    requestId: string,
    answer: ClassroomRequestStatus.Approved | ClassroomRequestStatus.Rejected,
  ): Promise<RequestForReview> {
    const request = await this.requests.findById(requestId);
    if (!request) throw new RequestNotFoundError();
    const { institutionId } = await this.authorize(actor, request);

    await this.transactions.run(async () => {
      const person = await this.users.lockById(request.userId);
      await this.institutions.lockByIds([institutionId]);
      // Checked again after waiting: the reviewer may have lost the classroom.
      const classroom = await this.authorize(actor, request);
      const current = await this.requests.findById(requestId);
      if (current?.status !== ClassroomRequestStatus.Pending) {
        throw new RequestAlreadyResolvedError();
      }
      if (answer === ClassroomRequestStatus.Approved) {
        if (
          request.type === ClassroomRequestType.Join &&
          person?.status !== UserStatus.Active
        ) {
          throw new RequesterNotActiveError();
        }
      }
      // First of all, so leaving does not find its own request still pending.
      await this.resolve(request, answer, actor.id);
      await this.audit.record({
        actorUserId: actor.id,
        action:
          answer === ClassroomRequestStatus.Approved
            ? 'request.approved'
            : 'request.rejected',
        entityType: 'classroom_request',
        entityId: requestId,
        institutionId,
        metadata: {
          type: request.type,
          classroomId: classroom.id,
          userId: request.userId,
        },
      });
      if (answer === ClassroomRequestStatus.Approved) {
        await this.apply(actor.id, request, classroom);
      }
    });
    const updated = await this.requests.getForReview(requestId);
    if (!updated) throw new RequestNotFoundError();
    return updated;
  }

  private async apply(
    actorId: string,
    request: ClassroomRequest,
    classroom: Classroom,
  ): Promise<void> {
    if (request.type === ClassroomRequestType.Join) {
      await this.enrollmentService.enter(actorId, classroom, request.userId);
      return;
    }
    const membership = await this.memberships.find(
      classroom.institutionId,
      request.userId,
    );
    const enrollment =
      membership && (await this.enrollments.find(classroom.id, membership.id));
    // Leaving in any other way cancels the request, so a pending one has an enrollment.
    if (enrollment?.status !== EnrollmentStatus.Active) {
      throw new RequestAlreadyResolvedError();
    }
    await this.enrollmentService.leave(actorId, enrollment, 'REQUEST_APPROVED');
  }

  private async authorize(
    actor: Actor,
    request: ClassroomRequest,
  ): Promise<Classroom> {
    try {
      return await this.access.authorize(actor, request.classroomId, 'STAFF');
    } catch (error) {
      // Word for word the answer for a request that does not exist.
      if (error instanceof ClassroomNotFoundError) {
        throw new RequestNotFoundError();
      }
      throw error;
    }
  }

  private async create(
    classroom: Classroom,
    userId: string,
    type: ClassroomRequestType,
    message: string | null,
  ): Promise<MyRequest> {
    if (await this.requests.hasPending(classroom.id, userId, type)) {
      throw new RequestAlreadyPendingError();
    }
    const { id } = await this.requests.create({
      classroomId: classroom.id,
      userId,
      type,
      message,
    });
    const created = await this.requests.getMine(id);
    if (!created) throw new RequestNotFoundError();
    return created;
  }

  private async resolve(
    request: ClassroomRequest,
    status: Exclude<ClassroomRequestStatus, ClassroomRequestStatus.Pending>,
    by: string,
  ): Promise<void> {
    if (
      !(await this.requests.resolve(request.id, status, by, this.clock.now()))
    ) {
      throw new RequestAlreadyResolvedError();
    }
  }

  private async lockActivePerson(userId: string): Promise<void> {
    const person = await this.users.lockById(userId);
    // The account may have been deleted after the request was authenticated.
    if (person?.status !== UserStatus.Active) {
      throw new RequesterNotActiveError();
    }
  }
}
