import { randomUUID } from 'node:crypto';
import {
  type Institution,
  InstitutionStatus,
} from '../../src/modules/institutions/domain/institution.js';
import type { InstitutionRepository } from '../../src/modules/institutions/domain/institution.repository.js';
import {
  type Membership,
  MembershipStatus,
} from '../../src/modules/institutions/domain/membership.js';
import type { MembershipRepository } from '../../src/modules/institutions/domain/membership.repository.js';

const copy = <T>(row: T | undefined) =>
  Promise.resolve(row ? { ...row } : null);

/** In-memory institutions. The searches are tested against PostgreSQL. */
export function createInstitutionFakes() {
  const db = {
    institutions: [] as Institution[],
    memberships: [] as Membership[],
  };
  const isActive = (row: Membership) => row.status === MembershipStatus.Active;

  const institutions: InstitutionRepository = {
    create: (input) => {
      const row: Institution = {
        id: randomUUID(),
        ...input,
        logoKey: null,
        status: InstitutionStatus.Active,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      db.institutions.push(row);
      return Promise.resolve({ ...row });
    },
    findById: (id) => copy(db.institutions.find((row) => row.id === id)),
    lockByIds: (ids) =>
      Promise.resolve(
        db.institutions
          .filter((row) => ids.includes(row.id))
          .map((row) => ({ ...row })),
      ),
    update: (id, changes) => {
      const row = db.institutions.find((item) => item.id === id);
      const present = Object.entries(changes).filter(
        ([, value]) => value !== undefined,
      );
      if (row) Object.assign(row, Object.fromEntries(present));
      return Promise.resolve();
    },
    updateStatus: (id, status) => {
      for (const row of db.institutions) if (row.id === id) row.status = status;
      return Promise.resolve();
    },
    search: () =>
      Promise.resolve({
        items: db.institutions,
        total: db.institutions.length,
      }),
  };

  const memberships: MembershipRepository = {
    find: (institutionId, userId) =>
      copy(
        db.memberships.find(
          (row) => row.institutionId === institutionId && row.userId === userId,
        ),
      ),
    findActiveById: (institutionId, id) =>
      copy(
        db.memberships.find(
          (row) =>
            row.institutionId === institutionId &&
            row.id === id &&
            isActive(row),
        ),
      ),
    listActiveByRole: (institutionId, role) =>
      Promise.resolve(
        db.memberships.filter(
          (row) =>
            row.institutionId === institutionId &&
            row.role === role &&
            isActive(row),
        ),
      ),
    listActiveOfUser: (userId) =>
      Promise.resolve(
        db.memberships
          .filter((row) => row.userId === userId && isActive(row))
          .map((membership) => ({
            membership: { ...membership },
            institution: db.institutions.find(
              (row) => row.id === membership.institutionId,
            )!,
          })),
      ),
    searchMembers: () => Promise.resolve({ items: [], total: 0 }),
    create: (input) => {
      const row: Membership = {
        id: randomUUID(),
        ...input,
        status: MembershipStatus.Active,
        endedAt: null,
      };
      db.memberships.push(row);
      return Promise.resolve({ ...row });
    },
    reactivate: (id, role, joinedAt) => {
      const row = db.memberships.find((item) => item.id === id);
      if (row) {
        Object.assign(row, {
          role,
          joinedAt,
          status: MembershipStatus.Active,
          endedAt: null,
        });
      }
      return Promise.resolve();
    },
    end: (id, endedAt) => {
      const row = db.memberships.find((item) => item.id === id);
      if (row) {
        Object.assign(row, { status: MembershipStatus.Removed, endedAt });
      }
      return Promise.resolve();
    },
  };
  return { db, institutions, memberships };
}
