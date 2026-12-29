import type { Institution } from '../domain/institution.js';
import type { Membership } from '../domain/membership.js';
import type { InstitutionMembershipOrmEntity } from './institution-membership.orm-entity.js';
import type { InstitutionOrmEntity } from './institution.orm-entity.js';

export function toInstitution(row: InstitutionOrmEntity): Institution {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    contactEmail: row.contactEmail,
    logoKey: row.logoKey,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toMembership(row: InstitutionMembershipOrmEntity): Membership {
  return {
    id: row.id,
    institutionId: row.institutionId,
    userId: row.userId,
    role: row.role,
    status: row.status,
    joinedAt: row.joinedAt,
    endedAt: row.endedAt,
  };
}
