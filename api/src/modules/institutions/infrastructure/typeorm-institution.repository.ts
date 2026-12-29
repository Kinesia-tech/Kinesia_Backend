import { In, type Repository } from 'typeorm';
import { type PageRequest, toOffset } from '../../../shared/domain/page.js';
import { PublicCodeTakenError } from '../../../shared/domain/public-code.js';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import { toLikeTerm } from '../../../shared/infrastructure/like-term.js';
import { isUniqueViolation } from '../../../shared/infrastructure/postgres-errors.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type {
  Institution,
  InstitutionChanges,
  InstitutionStatus,
  NewInstitution,
} from '../domain/institution.js';
import type {
  InstitutionFilters,
  InstitutionRepository,
} from '../domain/institution.repository.js';
import { toInstitution } from './institution.mappers.js';
import {
  INSTITUTIONS_CODE_UNIQUE,
  InstitutionOrmEntity,
} from './institution.orm-entity.js';

export class TypeormInstitutionRepository implements InstitutionRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<InstitutionOrmEntity> {
    return this.unitOfWork.manager.getRepository(InstitutionOrmEntity);
  }

  async create(institution: NewInstitution): Promise<Institution> {
    try {
      // The savepoint keeps an outer transaction usable, so the caller can retry with another code.
      return await this.unitOfWork.run(async () =>
        toInstitution(await insertRow(this.rows, institution)),
      );
    } catch (error) {
      if (isUniqueViolation(error, INSTITUTIONS_CODE_UNIQUE)) {
        throw new PublicCodeTakenError(institution.code);
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Institution | null> {
    const row = await this.rows.findOneBy({ id });
    return row && toInstitution(row);
  }

  async lockByIds(ids: string[]): Promise<Institution[]> {
    const rows = await this.rows.find({
      where: { id: In(ids) },
      order: { id: 'ASC' },
      // Does not block inserts that only reference the institution.
      lock: { mode: 'for_no_key_update' },
    });
    return rows.map(toInstitution);
  }

  async update(id: string, changes: InstitutionChanges): Promise<void> {
    const { name, contactEmail, logoKey } = changes;
    // Listed one by one, so an extra property in the input can never reach another column.
    await this.rows.update({ id }, { name, contactEmail, logoKey });
  }

  async updateStatus(id: string, status: InstitutionStatus): Promise<void> {
    await this.rows.update({ id }, { status });
  }

  async search(
    filters: InstitutionFilters,
    page: PageRequest,
  ): Promise<{ items: Institution[]; total: number }> {
    const { skip, take } = toOffset(page);
    const query = this.rows
      .createQueryBuilder('i')
      .orderBy('i.createdAt', 'DESC')
      .addOrderBy('i.id', 'ASC')
      .skip(skip)
      .take(take);
    if (filters.status) {
      query.andWhere('i.status = :status', { status: filters.status });
    }
    if (filters.search) {
      query.andWhere(
        '(i.name ILIKE :term OR i.contactEmail ILIKE :term OR i.code ILIKE :term)',
        { term: toLikeTerm(filters.search) },
      );
    }
    const [rows, total] = await query.getManyAndCount();
    return { items: rows.map(toInstitution), total };
  }
}
