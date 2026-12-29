import type { MembershipRole } from '../../../shared/domain/membership-role.js';
import type { PageRequest } from '../../../shared/domain/page.js';
import type { Institution } from './institution.js';
import type { Membership } from './membership.js';

export const MEMBERSHIP_REPOSITORY = Symbol('MEMBERSHIP_REPOSITORY');

export interface MemberFilters {
  role?: MembershipRole | undefined;
  /** Part of the full name or the KIN- code. */
  search?: string | undefined;
}

/** What an institution may see of a person: no email, phone or birth date (DEC-64). */
export interface Member {
  membershipId: string;
  role: MembershipRole;
  joinedAt: Date;
  userCode: string;
  firstName: string;
  lastName: string | null;
}

/** Every query about one institution takes its id, so none can reach another one by mistake. */
export interface MembershipRepository {
  /** Active or ended. */
  find(institutionId: string, userId: string): Promise<Membership | null>;
  findActiveById(
    institutionId: string,
    membershipId: string,
  ): Promise<Membership | null>;
  listActiveByRole(
    institutionId: string,
    role: MembershipRole,
  ): Promise<Membership[]>;
  /** Oldest first, whatever the status of the institution. */
  listActiveOfUser(
    userId: string,
  ): Promise<{ membership: Membership; institution: Institution }[]>;
  /** By name. */
  searchMembers(
    institutionId: string,
    filters: MemberFilters,
    page: PageRequest,
  ): Promise<{ items: Member[]; total: number }>;
  create(input: {
    institutionId: string;
    userId: string;
    role: MembershipRole;
    joinedAt: Date;
  }): Promise<Membership>;
  reactivate(id: string, role: MembershipRole, joinedAt: Date): Promise<void>;
  end(id: string, endedAt: Date): Promise<void>;
}
