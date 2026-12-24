import type { Repository } from 'typeorm';
import { PublicCodeTakenError } from '../../../shared/domain/public-code.js';
import { isUniqueViolation } from '../../../shared/infrastructure/postgres-errors.js';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import { type PageRequest, toOffset } from '../../../shared/domain/page.js';
import type { UserFilters, UserRepository } from '../domain/user.repository.js';
import {
  EmailTakenError,
  type NewUser,
  normalizeEmail,
  PlatformRole,
  type ProfileChanges,
  type User,
  UserStatus,
} from '../domain/user.js';
import { toUser } from './user.mapper.js';
import {
  USERS_EMAIL_UNIQUE,
  USERS_USER_CODE_UNIQUE,
  UserOrmEntity,
} from './user.orm-entity.js';

export class TypeormUserRepository implements UserRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<UserOrmEntity> {
    return this.unitOfWork.manager.getRepository(UserOrmEntity);
  }

  async create(user: NewUser): Promise<User> {
    try {
      // The savepoint keeps an outer transaction usable, so the caller can retry with another code.
      return await this.unitOfWork.run(async () => {
        return toUser(
          await insertRow(this.rows, {
            ...user,
            email: normalizeEmail(user.email),
          }),
        );
      });
    } catch (error) {
      if (isUniqueViolation(error, USERS_EMAIL_UNIQUE)) {
        throw new EmailTakenError();
      }
      if (isUniqueViolation(error, USERS_USER_CODE_UNIQUE)) {
        throw new PublicCodeTakenError(user.userCode);
      }
      throw error;
    }
  }

  async findById(id: string): Promise<User | null> {
    const row = await this.rows.findOneBy({ id });
    return row && toUser(row);
  }

  async findByEmail(email: string): Promise<User | null> {
    const row = await this.rows.findOneBy({ email: normalizeEmail(email) });
    return row && toUser(row);
  }

  async lockById(id: string): Promise<User | null> {
    const row = await this.rows.findOne({
      where: { id },
      // Does not block inserts that only reference the user.
      lock: { mode: 'for_no_key_update' },
    });
    return row && toUser(row);
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.rows.update({ id }, { passwordHash });
  }

  async lockActiveAdministrators(): Promise<User[]> {
    const rows = await this.rows.find({
      where: { platformRole: PlatformRole.Admin, status: UserStatus.Active },
      order: { id: 'ASC' },
      lock: { mode: 'for_no_key_update' },
    });
    return rows.map(toUser);
  }

  async updateProfile(id: string, changes: ProfileChanges): Promise<void> {
    const { firstName, lastName, phone, avatarKey } = changes;
    // Listed one by one, so an extra property in the input can never reach another column.
    await this.rows.update({ id }, { firstName, lastName, phone, avatarKey });
  }

  async updateStatus(
    id: string,
    status: UserStatus,
    deletedAt: Date | null,
  ): Promise<void> {
    await this.rows.update({ id }, { status, deletedAt });
  }

  async search(
    filters: UserFilters,
    page: PageRequest,
  ): Promise<{ items: User[]; total: number }> {
    const { skip, take } = toOffset(page);
    const query = this.rows
      .createQueryBuilder('u')
      .orderBy('u.createdAt', 'DESC')
      // Accounts created at the same moment must not jump between pages.
      .addOrderBy('u.id', 'ASC')
      .skip(skip)
      .take(take);
    if (filters.status) {
      query.andWhere('u.status = :status', { status: filters.status });
    }
    if (filters.platformRole) {
      query.andWhere('u.platformRole = :role', { role: filters.platformRole });
    }
    if (filters.search) {
      query.andWhere(
        `(concat_ws(' ', u.firstName, u.lastName) ILIKE :term
          OR u.email ILIKE :term OR u.userCode ILIKE :term)`,
        // % and _ are searched as written.
        { term: `%${filters.search.replace(/[\\%_]/g, '\\$&')}%` },
      );
    }
    const [rows, total] = await query.getManyAndCount();
    return { items: rows.map(toUser), total };
  }
}
