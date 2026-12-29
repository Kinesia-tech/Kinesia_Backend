import { describe, expect, it, vi } from 'vitest';
import type { PasswordHasher } from '../../../shared/domain/password-hasher.port.js';
import { PublicCodeTakenError } from '../../../shared/domain/public-code.js';
import type { UserRepository } from '../domain/user.repository.js';
import { type NewUser, PlatformRole, type User } from '../domain/user.js';
import {
  AdminEmailInUseError,
  EnsureAdminUseCase,
} from './ensure-admin.use-case.js';

const input = { email: 'admin@example.com', password: 'a-private-password' };

function setup(existing: Partial<User> | null) {
  const create = vi.fn((user: NewUser) => Promise.resolve(user as User));
  const users: UserRepository = {
    create,
    findById: () => Promise.resolve(null),
    findByEmail: () => Promise.resolve(existing as User | null),
    findByCode: () => Promise.resolve(null),
    lockById: () => Promise.resolve(null),
    lockActiveAdministrators: () => Promise.resolve([]),
    updatePasswordHash: () => Promise.resolve(),
    updateProfile: () => Promise.resolve(),
    updateStatus: () => Promise.resolve(),
    search: () => Promise.resolve({ items: [], total: 0 }),
  };
  const hash = vi.fn((plain: string) => Promise.resolve(`hashed:${plain}`));
  const hasher: PasswordHasher = {
    hash,
    verify: () => Promise.resolve(false),
  };
  return { useCase: new EnsureAdminUseCase(users, hasher), create, hash };
}

describe('EnsureAdminUseCase', () => {
  it('creates an administrator with a KIN code and a protected password', async () => {
    const { useCase, create } = setup(null);
    const { created } = await useCase.execute(input);
    expect(created).toBe(true);
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        userCode: expect.stringMatching(/^KIN-/) as string,
        platformRole: PlatformRole.Admin,
        passwordHash: `hashed:${input.password}`,
      }),
    );
  });

  it('retries when the code is taken', async () => {
    const { useCase, create } = setup(null);
    create.mockRejectedValueOnce(new PublicCodeTakenError('KIN-AAAAAA'));
    await expect(useCase.execute(input)).resolves.toMatchObject({
      created: true,
    });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('leaves an existing administrator alone', async () => {
    const { useCase, create, hash } = setup({
      platformRole: PlatformRole.Admin,
    });
    await expect(useCase.execute(input)).resolves.toMatchObject({
      created: false,
    });
    expect(create).not.toHaveBeenCalled();
    expect(hash).not.toHaveBeenCalled();
  });

  it('refuses to promote an account that is not an administrator', async () => {
    const { useCase, create } = setup({ platformRole: PlatformRole.User });
    await expect(useCase.execute(input)).rejects.toThrow(AdminEmailInUseError);
    expect(create).not.toHaveBeenCalled();
  });
});
