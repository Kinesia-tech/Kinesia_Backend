import type { PasswordToken } from '../domain/password-token.js';
import type { RefreshToken } from '../domain/refresh-token.js';
import type { PasswordTokenOrmEntity } from './password-token.orm-entity.js';
import type { RefreshTokenOrmEntity } from './refresh-token.orm-entity.js';

export function toRefreshToken(row: RefreshTokenOrmEntity): RefreshToken {
  return {
    id: row.id,
    userId: row.userId,
    tokenHash: row.tokenHash,
    familyId: row.familyId,
    expiresAt: row.expiresAt,
    rotatedAt: row.rotatedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}

export function toPasswordToken(row: PasswordTokenOrmEntity): PasswordToken {
  return {
    id: row.id,
    userId: row.userId,
    purpose: row.purpose,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    createdAt: row.createdAt,
  };
}
