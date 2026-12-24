import { describe, expect, it } from 'vitest';
import { PasswordTokenPurpose } from '../domain/password-token.js';
import { PasswordTokenOrmEntity } from './password-token.orm-entity.js';
import { RefreshTokenOrmEntity } from './refresh-token.orm-entity.js';
import { toPasswordToken, toRefreshToken } from './token.mappers.js';

const at = new Date('2026-12-23T00:00:00Z');

describe('token mappers', () => {
  it('turns rows into plain domain objects', () => {
    const refresh = {
      id: 'r',
      userId: 'u',
      tokenHash: 'h',
      familyId: 'f',
      expiresAt: at,
      rotatedAt: at,
      revokedAt: null,
      createdAt: at,
    };
    const password = {
      id: 'p',
      userId: 'u',
      purpose: PasswordTokenPurpose.Activation,
      tokenHash: 'h',
      expiresAt: at,
      usedAt: null,
      createdAt: at,
    };
    expect(
      toRefreshToken(Object.assign(new RefreshTokenOrmEntity(), refresh)),
    ).toStrictEqual(refresh);
    expect(
      toPasswordToken(Object.assign(new PasswordTokenOrmEntity(), password)),
    ).toStrictEqual(password);
  });
});
