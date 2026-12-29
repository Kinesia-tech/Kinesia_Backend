import type { Clock } from '../../../shared/domain/clock.port.js';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { MembershipService } from '../../institutions/application/membership.service.js';
import { MembershipStatus } from '../../institutions/domain/membership.js';
import type { MembershipRepository } from '../../institutions/domain/membership.repository.js';
import type { Classroom } from '../domain/classroom.js';
import { StaffCannotJoinError } from '../domain/classroom-request.js';
import type { ClassroomRequestRepository } from '../domain/classroom-request.repository.js';
import {
  type Enrollment,
  EnrollmentNotFoundError,
} from '../domain/enrollment.js';
import type { EnrollmentRepository } from '../domain/enrollment.repository.js';

/**
 * Every entry and exit of a student goes through here. Call it inside a transaction that holds the
 * institution (and, to enter, the person before it).
 */
export class EnrollmentService {
  constructor(
    private readonly enrollments: EnrollmentRepository,
    private readonly requests: ClassroomRequestRepository,
    private readonly memberships: MembershipRepository,
    private readonly membershipService: MembershipService,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async enter(
    actorId: string,
    classroom: Classroom,
    userId: string,
  ): Promise<void> {
    const { institutionId } = classroom;
    let membership = await this.memberships.find(institutionId, userId);
    if (membership?.status !== MembershipStatus.Active) {
      membership = await this.membershipService.start({
        actorId,
        institutionId,
        userId,
        role: MembershipRole.Student,
      });
    }
    // The database cannot check it: the role lives in the membership.
    if (membership.role !== MembershipRole.Student) {
      throw new StaffCannotJoinError();
    }
    const now = this.clock.now();
    const previous = await this.enrollments.find(classroom.id, membership.id);
    if (previous) await this.enrollments.reactivate(previous.id, now);
    const { id } =
      previous ??
      (await this.enrollments.create(classroom, membership.id, now));
    await this.audit.record({
      actorUserId: actorId,
      action: 'enrollment.started',
      entityType: 'enrollment',
      entityId: id,
      institutionId,
      metadata: {
        userId,
        classroomId: classroom.id,
        returning: previous !== null,
      },
    });
  }

  /** Leaving the last classroom also ends the membership (INSTRUCTIONS §8). */
  async leave(
    actorId: string,
    enrollment: Enrollment,
    reason: 'REQUEST_APPROVED' | 'STUDENT_REMOVED',
  ): Promise<void> {
    const { classroomId, institutionId, membershipId } = enrollment;
    const membership = await this.memberships.findActiveById(
      institutionId,
      membershipId,
    );
    if (!membership) throw new EnrollmentNotFoundError();
    const now = this.clock.now();
    await this.enrollments.end(enrollment.id, now);
    await this.requests.cancelPendingLeave(
      classroomId,
      membership.userId,
      actorId,
      now,
    );
    await this.audit.record({
      actorUserId: actorId,
      action: 'enrollment.ended',
      entityType: 'enrollment',
      entityId: enrollment.id,
      institutionId,
      metadata: { userId: membership.userId, classroomId, reason },
    });
    if ((await this.enrollments.countActiveOfMembership(membershipId)) === 0) {
      await this.membershipService.end(
        actorId,
        membership,
        'LAST_CLASSROOM_LEFT',
      );
    }
  }
}
