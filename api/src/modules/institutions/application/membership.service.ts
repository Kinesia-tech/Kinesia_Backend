import type { Clock } from '../../../shared/domain/clock.port.js';
import type { FileStorage } from '../../../shared/domain/file-storage.port.js';
import { IMAGE_URL_TTL_SECONDS } from '../../../shared/domain/image.js';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { ClassroomLinks } from '../../classrooms/domain/classroom-links.port.js';
import { ClassroomRequestType } from '../../classrooms/domain/classroom-request.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { UserStatus } from '../../users/domain/user.js';
import { InstitutionStatus } from '../domain/institution.js';
import type { InstitutionRepository } from '../domain/institution.repository.js';
import {
  LastInstitutionAdminError,
  type Membership,
  MembershipStatus,
} from '../domain/membership.js';
import type { MembershipRepository } from '../domain/membership.repository.js';

/** `Membership` of FRONTEND_INTEGRATION §3. */
export interface MyMembership {
  id: string;
  role: MembershipRole;
  institution: {
    id: string;
    code: string;
    name: string;
    logoUrl: string | null;
    status: 'ACTIVE' | 'SUSPENDED';
  };
}

export type EndReason =
  | 'TEACHER_REMOVED'
  | 'ADMINISTRATOR_REMOVED'
  | 'LAST_CLASSROOM_LEFT'
  | 'ACCOUNT_DELETED';

/** Every start and end of a membership goes through here, so the audit log has the whole history. */
export class MembershipService {
  constructor(
    private readonly institutions: InstitutionRepository,
    private readonly memberships: MembershipRepository,
    private readonly users: UserRepository,
    private readonly classroomLinks: ClassroomLinks,
    private readonly storage: FileStorage,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  async listMine(userId: string): Promise<MyMembership[]> {
    const mine: MyMembership[] = [];
    for (const {
      membership,
      institution,
    } of await this.memberships.listActiveOfUser(userId)) {
      const { id, code, name, logoKey, status } = institution;
      if (status === InstitutionStatus.Deleted) continue;
      const logoUrl = logoKey
        ? await this.storage.createDownloadUrl(logoKey, IMAGE_URL_TTL_SECONDS)
        : null;
      mine.push({
        id: membership.id,
        role: membership.role,
        institution: { id, code, name, logoUrl, status },
      });
    }
    return mine;
  }

  /** Call it inside a transaction that holds the person and the institution. */
  async start(input: {
    actorId: string;
    institutionId: string;
    userId: string;
    role: MembershipRole;
  }): Promise<Membership> {
    const { actorId, institutionId, userId, role } = input;
    const joinedAt = this.clock.now();
    if (role !== MembershipRole.Student) {
      // Staff cannot be students there, so nobody should find a request to approve.
      await this.classroomLinks.cancelPendingRequests(
        { userId, institutionId },
        actorId,
        joinedAt,
      );
    }
    const previous = await this.memberships.find(institutionId, userId);
    let membership: Membership;
    if (previous) {
      await this.memberships.reactivate(previous.id, role, joinedAt);
      membership = {
        ...previous,
        role,
        joinedAt,
        status: MembershipStatus.Active,
        endedAt: null,
      };
    } else {
      membership = await this.memberships.create({
        institutionId,
        userId,
        role,
        joinedAt,
      });
    }
    await this.audit.record({
      actorUserId: actorId,
      action: 'membership.started',
      entityType: 'membership',
      entityId: membership.id,
      institutionId,
      metadata: { userId, role, returning: previous !== null },
    });
    return membership;
  }

  /** Also leaves its classrooms. Call it inside a transaction that holds the institution. */
  async end(
    actorId: string,
    membership: Membership,
    reason: EndReason,
  ): Promise<void> {
    const { id, userId, institutionId } = membership;
    const now = this.clock.now();
    const classrooms = await this.classroomLinks.endAllOfMembership(id, now);
    await this.classroomLinks.cancelPendingRequests(
      { userId, institutionId, type: ClassroomRequestType.Leave },
      actorId,
      now,
    );
    await this.memberships.end(id, now);
    await this.audit.record({
      actorUserId: actorId,
      action: 'membership.ended',
      entityType: 'membership',
      entityId: id,
      institutionId,
      metadata: {
        userId,
        role: membership.role,
        joinedAt: membership.joinedAt,
        reason,
        classrooms,
      },
    });
  }

  /** For a deleted account. Call it inside the transaction that holds the person. */
  async endAllOfUser(actorId: string, userId: string): Promise<void> {
    const candidates = await this.memberships.listActiveOfUser(userId);
    if (candidates.length > 0) {
      await this.institutions.lockByIds(
        candidates.map(({ institution }) => institution.id),
      );
    }
    // After the lock: someone archiving a classroom holds it and waits for these same requests.
    await this.classroomLinks.cancelPendingRequests(
      { userId },
      actorId,
      this.clock.now(),
    );
    // Read again: the institution may have changed while waiting for the lock.
    const active = await this.memberships.listActiveOfUser(userId);
    for (const { membership, institution } of active) {
      if (
        membership.role === MembershipRole.InstitutionAdmin &&
        institution.status !== InstitutionStatus.Deleted
      ) {
        await this.assertNotLastAdministrator(institution.id, userId);
      }
      await this.end(actorId, membership, 'ACCOUNT_DELETED');
    }
  }

  /** Only another active account counts (DEC-66). Call it while holding the institution. */
  async assertNotLastAdministrator(
    institutionId: string,
    userId: string,
  ): Promise<void> {
    for (const other of await this.memberships.listActiveByRole(
      institutionId,
      MembershipRole.InstitutionAdmin,
    )) {
      if (other.userId === userId) continue;
      const account = await this.users.findById(other.userId);
      if (account?.status === UserStatus.Active) return;
    }
    throw new LastInstitutionAdminError();
  }
}
