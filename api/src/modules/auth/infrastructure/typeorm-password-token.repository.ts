import { IsNull, type Repository } from 'typeorm';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { PasswordTokenRepository } from '../domain/password-token.repository.js';
import type {
  NewPasswordToken,
  PasswordToken,
} from '../domain/password-token.js';
import { PasswordTokenOrmEntity } from './password-token.orm-entity.js';
import { toPasswordToken } from './token.mappers.js';

export class TypeormPasswordTokenRepository implements PasswordTokenRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<PasswordTokenOrmEntity> {
    return this.unitOfWork.manager.getRepository(PasswordTokenOrmEntity);
  }

  async create(token: NewPasswordToken): Promise<PasswordToken> {
    return toPasswordToken(await insertRow(this.rows, token));
  }

  async findByTokenHash(tokenHash: string): Promise<PasswordToken | null> {
    const row = await this.rows.findOneBy({ tokenHash });
    return row && toPasswordToken(row);
  }

  async useAllOfUser(userId: string, at: Date): Promise<void> {
    await this.rows.update({ userId, usedAt: IsNull() }, { usedAt: at });
  }
}
