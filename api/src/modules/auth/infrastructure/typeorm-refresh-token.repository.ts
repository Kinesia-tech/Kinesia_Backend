import { IsNull, type Repository } from 'typeorm';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { RefreshTokenRepository } from '../domain/refresh-token.repository.js';
import type { NewRefreshToken, RefreshToken } from '../domain/refresh-token.js';
import { RefreshTokenOrmEntity } from './refresh-token.orm-entity.js';
import { toRefreshToken } from './token.mappers.js';

export class TypeormRefreshTokenRepository implements RefreshTokenRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<RefreshTokenOrmEntity> {
    return this.unitOfWork.manager.getRepository(RefreshTokenOrmEntity);
  }

  async create(token: NewRefreshToken): Promise<RefreshToken> {
    return toRefreshToken(await insertRow(this.rows, token));
  }

  async findByTokenHash(tokenHash: string): Promise<RefreshToken | null> {
    const row = await this.rows.findOneBy({ tokenHash });
    return row && toRefreshToken(row);
  }

  async markRotated(id: string, at: Date): Promise<void> {
    await this.rows.update({ id }, { rotatedAt: at });
  }

  async revokeFamily(familyId: string, at: Date): Promise<void> {
    await this.rows.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: at },
    );
  }

  async revokeAllOfUser(userId: string, at: Date): Promise<void> {
    await this.rows.update({ userId, revokedAt: IsNull() }, { revokedAt: at });
  }
}
