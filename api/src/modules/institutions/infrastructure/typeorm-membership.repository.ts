import { In, type Repository } from 'typeorm';
import type { MembershipRole } from '../../../shared/domain/membership-role.js';
import { type PageRequest, toOffset } from '../../../shared/domain/page.js';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import { toLikeTerm } from '../../../shared/infrastructure/like-term.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { Institution } from '../domain/institution.js';
import { type Membership, MembershipStatus } from '../domain/membership.js';
import type {
  Member,
  MemberFilters,
  MembershipRepository,
} from '../domain/membership.repository.js';
import { InstitutionMembershipOrmEntity } from './institution-membership.orm-entity.js';
import { toInstitution, toMembership } from './institution.mappers.js';
import { InstitutionOrmEntity } from './institution.orm-entity.js';

const ACTIVE = MembershipStatus.Active;

export class TypeormMembershipRepository implements MembershipRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<InstitutionMembershipOrmEntity> {
    return this.unitOfWork.manager.getRepository(
      InstitutionMembershipOrmEntity,
    );
  }

  async find(
    institutionId: string,
    userId: string,
  ): Promise<Membership | null> {
    const row = await this.rows.findOneBy({ institutionId, userId });
    return row && toMembership(row);
  }

  async findActiveById(
    institutionId: string,
    membershipId: string,
  ): Promise<Membership | null> {
    const row = await this.rows.findOneBy({
      id: membershipId,
      institutionId,
      status: ACTIVE,
    });
    return row && toMembership(row);
  }

  async listActiveByRole(
    institutionId: string,
    role: MembershipRole,
  ): Promise<Membership[]> {
    const rows = await this.rows.find({
      where: { institutionId, role, status: ACTIVE },
      order: { joinedAt: 'ASC', id: 'ASC' },
    });
    return rows.map(toMembership);
  }

  async listActiveOfUser(
    userId: string,
  ): Promise<{ membership: Membership; institution: Institution }[]> {
    const memberships = await this.rows.find({
      where: { userId, status: ACTIVE },
      order: { joinedAt: 'ASC', id: 'ASC' },
    });
    if (memberships.length === 0) return [];
    const institutions = await this.unitOfWork.manager
      .getRepository(InstitutionOrmEntity)
      .findBy({ id: In(memberships.map((row) => row.institutionId)) });
    const byId = new Map(
      institutions.map((row) => [row.id, toInstitution(row)]),
    );
    return memberships.flatMap((row) => {
      const institution = byId.get(row.institutionId);
      return institution
        ? [{ membership: toMembership(row), institution }]
        : [];
    });
  }

  async searchMembers(
    institutionId: string,
    filters: MemberFilters,
    page: PageRequest,
  ): Promise<{ items: Member[]; total: number }> {
    const { skip, take } = toOffset(page);
    const query = this.rows
      .createQueryBuilder('m')
      // By table name: the entity belongs to another module (DEC-48).
      .innerJoin('users', 'u', 'u.id = m.user_id')
      .where('m.institution_id = :institutionId', { institutionId })
      .andWhere('m.status = :status', { status: ACTIVE });
    if (filters.role) {
      query.andWhere('m.role = :role', { role: filters.role });
    }
    if (filters.search) {
      query.andWhere(
        `(concat_ws(' ', u.first_name, u.last_name) ILIKE :term OR u.user_code ILIKE :term)`,
        { term: toLikeTerm(filters.search) },
      );
    }
    const total = await query.getCount();
    const items = await query
      .select('m.id', 'membershipId')
      .addSelect('m.role', 'role')
      .addSelect('m.joined_at', 'joinedAt')
      .addSelect('u.user_code', 'userCode')
      .addSelect('u.first_name', 'firstName')
      .addSelect('u.last_name', 'lastName')
      .orderBy('u.first_name', 'ASC')
      .addOrderBy('u.last_name', 'ASC')
      .addOrderBy('m.id', 'ASC')
      .offset(skip)
      .limit(take)
      .getRawMany<Member>();
    return { items, total };
  }

  async create(input: {
    institutionId: string;
    userId: string;
    role: MembershipRole;
    joinedAt: Date;
  }): Promise<Membership> {
    return toMembership(await insertRow(this.rows, input));
  }

  async reactivate(
    id: string,
    role: MembershipRole,
    joinedAt: Date,
  ): Promise<void> {
    await this.rows.update(
      { id },
      { role, joinedAt, status: ACTIVE, endedAt: null },
    );
  }

  async end(id: string, endedAt: Date): Promise<void> {
    await this.rows.update(
      { id, status: ACTIVE },
      { status: MembershipStatus.Removed, endedAt },
    );
  }
}
