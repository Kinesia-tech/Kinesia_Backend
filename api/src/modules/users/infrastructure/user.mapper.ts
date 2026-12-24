import type { User } from '../domain/user.js';
import type { UserOrmEntity } from './user.orm-entity.js';

export function toUser(row: UserOrmEntity): User {
  return {
    id: row.id,
    userCode: row.userCode,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    passwordHash: row.passwordHash,
    phone: row.phone,
    birthDate: row.birthDate,
    avatarKey: row.avatarKey,
    platformRole: row.platformRole,
    status: row.status,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
