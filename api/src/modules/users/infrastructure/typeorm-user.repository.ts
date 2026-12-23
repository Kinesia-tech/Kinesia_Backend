import type { Repository } from 'typeorm';
import { PublicCodeTakenError } from '../../../shared/domain/public-code.js';
import { isUniqueViolation } from '../../../shared/infrastructure/postgres-errors.js';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { UserRepository } from '../domain/user.repository.js';
import {
  EmailTakenError,
  type NewUser,
  normalizeEmail,
  type User,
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
}
