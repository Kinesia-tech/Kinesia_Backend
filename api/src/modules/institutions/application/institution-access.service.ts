import type { MembershipRole } from '../../../shared/domain/membership-role.js';
import {
  InstitutionNotFoundError,
  InstitutionStatus,
  InstitutionSuspendedError,
} from '../domain/institution.js';
import type { InstitutionRepository } from '../domain/institution.repository.js';
import {
  InstitutionRoleRequiredError,
  type Membership,
  MembershipStatus,
} from '../domain/membership.js';
import type { MembershipRepository } from '../domain/membership.repository.js';

export interface Actor {
  id: string;
  platformRole: 'ADMIN' | 'USER';
}

/** The only place that decides who enters an institution. Read on every request (DEC-36). */
export class InstitutionAccessService {
  constructor(
    private readonly institutions: InstitutionRepository,
    private readonly memberships: MembershipRepository,
  ) {}

  /** Returns the membership that gives access, or null for the general administrator. */
  async authorize(
    actor: Actor,
    institutionId: string,
    roles: readonly MembershipRole[],
  ): Promise<Membership | null> {
    const institution = await this.institutions.findById(institutionId);
    if (!institution || institution.status === InstitutionStatus.Deleted) {
      throw new InstitutionNotFoundError();
    }
    if (actor.platformRole === 'ADMIN') return null;

    const membership = await this.memberships.find(institutionId, actor.id);
    // Before anything else about the institution: outsiders must not learn that it exists.
    if (membership?.status !== MembershipStatus.Active) {
      throw new InstitutionNotFoundError();
    }
    if (institution.status === InstitutionStatus.Suspended) {
      throw new InstitutionSuspendedError();
    }
    if (!roles.includes(membership.role)) {
      throw new InstitutionRoleRequiredError();
    }
    return membership;
  }
}
