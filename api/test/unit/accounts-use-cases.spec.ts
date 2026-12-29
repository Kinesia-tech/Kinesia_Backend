import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LegalDocumentType } from '../../src/modules/legal/domain/legal-document.js';
import {
  PlatformRole,
  type User,
  UserStatus,
} from '../../src/modules/users/domain/user.js';
import { MAX_IMAGE_BYTES } from '../../src/shared/domain/image.js';
import { createAuthFakes } from '../support/auth-fakes.js';
import { IMAGES } from '../support/images.js';

const PASSWORD = 'first-password';
const code = (value: string) =>
  expect.objectContaining({ code: value }) as Error;
const field = (name: string) =>
  expect.objectContaining({
    code: 'VALIDATION_ERROR',
    details: [expect.objectContaining({ field: name })],
  }) as Error;

describe('profile and account use cases', () => {
  let t: ReturnType<typeof createAuthFakes>;

  const person = async (
    changes: Partial<User> = {},
    birthDate = '1990-05-20',
  ) => {
    const email = `${randomUUID()}@example.com`;
    const session = await t.register.execute({
      firstName: 'Ana',
      lastName: 'Pérez',
      email,
      password: PASSWORD,
      birthDate,
      guardianDeclaration: true,
    });
    const row = t.db.users.find((user) => user.email === email)!;
    Object.assign(row, changes);
    return { ...session, id: row.id, email, row };
  };
  const admin = () => person({ platformRole: PlatformRole.Admin });

  beforeEach(() => {
    t = createAuthFakes();
    t.publish(LegalDocumentType.TermsAndPrivacy);
  });

  describe('photo', () => {
    const upload = async (
      userId: string,
      body: Buffer = IMAGES['image/png'],
      contentType = 'image/png',
    ) => {
      const { key } = await t.profile.startAvatarUpload(userId, {
        contentType: 'image/png',
        // What the client says, which the file may not respect.
        sizeBytes: 10,
      });
      t.files.set(key, { body, contentType });
      return key;
    };

    it('uses the owner and a random name in the key', async () => {
      const file = { contentType: 'image/webp', sizeBytes: 10 } as const;
      const one = await t.profile.startAvatarUpload('user-id', file);
      const two = await t.profile.startAvatarUpload('user-id', file);
      expect(one.key).toMatch(/^avatars\/user-id\/[0-9a-f-]{36}\.webp$/);
      expect(two.key).not.toBe(one.key);
    });

    it('saves a photo, replaces it and deletes the previous one', async () => {
      const { id } = await person();
      const first = await upload(id);
      const saved = await t.profile.execute(id, { avatarKey: first });
      expect(saved.avatarUrl).toBe(`https://get/${first}?ttl=900`);

      const second = await upload(id);
      await t.profile.execute(id, { avatarKey: second });
      expect([...t.files.keys()]).toEqual([second]);

      // Sending the current photo again must not delete it.
      await t.profile.execute(id, { avatarKey: second });
      expect([...t.files.keys()]).toEqual([second]);

      const cleared = await t.profile.execute(id, { avatarKey: null });
      expect(cleared.avatarUrl).toBeNull();
      expect(t.files.size).toBe(0);
    });

    it('keeps the new photo when the previous one cannot be deleted', async () => {
      const { id, row } = await person();
      await t.profile.execute(id, { avatarKey: await upload(id) });
      vi.spyOn(t.storage, 'remove').mockResolvedValue(false);
      const second = await upload(id);
      await t.profile.execute(id, { avatarKey: second });
      expect(row.avatarKey).toBe(second);
    });

    it("rejects someone else's photo without deleting it", async () => {
      const owner = await person();
      const other = await person();
      const key = await upload(owner.id);
      for (const avatarKey of [
        key,
        `avatars/${other.id}/../${owner.id}/x.png`,
        `avatars/${other.id}/photo.png`,
        `logos/${other.id}/${randomUUID()}.png`,
      ]) {
        await expect(
          t.profile.execute(other.id, { avatarKey }),
        ).rejects.toEqual(field('avatarKey'));
      }
      expect(t.files.has(key)).toBe(true);
    });

    it.each([
      ['text with an image type', Buffer.from('hello'), 'image/png'],
      ['an image with another type', IMAGES['image/webp'], 'image/png'],
      ['an image with another extension', IMAGES['image/webp'], 'image/webp'],
      ['a huge file', Buffer.alloc(MAX_IMAGE_BYTES + 1), 'image/png'],
    ])('rejects and deletes %s', async (_case, body, type) => {
      const { id, row } = await person();
      const key = await upload(id, body, type);
      await expect(
        t.profile.execute(id, { avatarKey: key, firstName: 'Otra' }),
      ).rejects.toEqual(field('avatarKey'));
      expect(t.files.has(key)).toBe(false);
      expect(row).toMatchObject({ avatarKey: null, firstName: 'Ana' });
    });

    it('rejects a key that was never uploaded', async () => {
      const { id } = await person();
      const key = `avatars/${id}/${randomUUID()}.png`;
      await expect(t.profile.execute(id, { avatarKey: key })).rejects.toEqual(
        field('avatarKey'),
      );
    });
  });

  it('changes only the fields that were sent', async () => {
    const { id } = await person();
    await t.profile.execute(id, { phone: '+573001234567' });
    const profile = await t.profile.execute(id, { firstName: 'Luz' });
    expect(profile).toMatchObject({
      firstName: 'Luz',
      lastName: 'Pérez',
      phone: '+573001234567',
    });
    expect((await t.profile.execute(id, { phone: null })).phone).toBeNull();
    await expect(t.profile.execute('nobody', {})).rejects.toEqual(
      code('NOT_FOUND'),
    );
  });

  describe('change password', () => {
    const change = (userId: string, currentPassword = PASSWORD) =>
      t.changePassword.execute({
        userId,
        currentPassword,
        newPassword: 'second-password',
      });

    it('closes the other sessions, cancels links and returns a new session', async () => {
      const { id, email, refreshToken } = await person();
      await t.requestReset.execute(email);
      const session = await change(id);
      await expect(t.refresh.execute(refreshToken)).rejects.toThrow();
      await t.refresh.execute(session.refreshToken);
      expect(t.db.password.every((token) => token.usedAt)).toBe(true);
      await t.login.execute({ email, password: 'second-password' });
    });

    it('needs the current password and an active account', async () => {
      const { id, row, refreshToken } = await person();
      await expect(change(id, 'wrong')).rejects.toEqual(
        field('currentPassword'),
      );
      await t.refresh.execute(refreshToken);
      const racing = change(id);
      row.passwordHash = 'hash:changed-meanwhile';
      await expect(racing).rejects.toEqual(field('currentPassword'));
      row.passwordHash = `hash:${PASSWORD}`;
      row.status = UserStatus.Suspended;
      await expect(change(id)).rejects.toEqual(code('ACCOUNT_SUSPENDED'));
      row.status = UserStatus.Deleted;
      await expect(change(id)).rejects.toEqual(code('UNAUTHORIZED'));
      await expect(change('nobody')).rejects.toEqual(code('UNAUTHORIZED'));
    });
  });

  describe('delete own account', () => {
    it('needs the password, closes sessions and keeps the data', async () => {
      const { id, email, row, refreshToken } = await person();
      await expect(t.accounts.deleteOwn(id, 'wrong')).rejects.toEqual(
        field('password'),
      );
      await t.accounts.deleteOwn(id, PASSWORD);
      expect(row).toMatchObject({ status: 'DELETED', email });
      expect(row.deletedAt).toEqual(t.clock.now());
      await expect(t.refresh.execute(refreshToken)).rejects.toThrow();
      expect(t.db.audit.at(-1)).toMatchObject({
        actorUserId: id,
        action: 'user.deleted',
        entityId: id,
      });
      await expect(t.accounts.deleteOwn(id, PASSWORD)).rejects.toEqual(
        code('NOT_FOUND'),
      );
      await expect(t.accounts.deleteOwn('nobody', PASSWORD)).rejects.toEqual(
        code('NOT_FOUND'),
      );
    });

    it('rejects the last administrator', async () => {
      const one = await admin();
      await expect(t.accounts.deleteOwn(one.id, PASSWORD)).rejects.toEqual(
        code('LAST_ADMINISTRATOR'),
      );
      // A suspended administrator does not count.
      const two = await admin();
      two.row.status = UserStatus.Suspended;
      await expect(t.accounts.deleteOwn(one.id, PASSWORD)).rejects.toEqual(
        code('LAST_ADMINISTRATOR'),
      );
      two.row.status = UserStatus.Active;
      await t.accounts.deleteOwn(one.id, PASSWORD);
    });

    it('stops if the password changes in the meantime', async () => {
      const { id, row } = await person();
      const racing = t.accounts.deleteOwn(id, PASSWORD);
      row.passwordHash = 'hash:other';
      await expect(racing).rejects.toEqual(field('password'));
    });
  });

  describe('administration', () => {
    it('blocks with a reason and reactivates without restoring sessions', async () => {
      const boss = await admin();
      const { id, refreshToken, email } = await person();
      await t.requestReset.execute(email);
      const change = (status: UserStatus, reason: string | null = null) =>
        t.accounts.changeAsAdministrator({
          actorId: boss.id,
          userId: id,
          status,
          reason,
        });
      await expect(change(UserStatus.Banned, 'spam')).resolves.toMatchObject({
        status: 'BANNED',
      });
      expect(t.db.audit.at(-1)).toMatchObject({
        actorUserId: boss.id,
        action: 'user.banned',
        entityId: id,
        metadata: { from: 'ACTIVE', to: 'BANNED', reason: 'spam' },
      });
      expect(t.db.password.every((token) => token.usedAt)).toBe(true);

      const entries = t.db.audit.length;
      await change(UserStatus.Banned);
      expect(t.db.audit).toHaveLength(entries);

      await change(UserStatus.Active);
      expect(t.db.audit.at(-1)?.action).toBe('user.reactivated');
      await expect(t.refresh.execute(refreshToken)).rejects.toThrow();

      await change(UserStatus.Deleted);
      await expect(change(UserStatus.Suspended)).rejects.toEqual(
        code('ACCOUNT_DELETED'),
      );
      await expect(change(UserStatus.Active)).resolves.toMatchObject({
        status: 'ACTIVE',
        deletedAt: null,
      });
    });

    it('protects the own account and needs an active administrator', async () => {
      const boss = await admin();
      const { id } = await person();
      const change = (actorId: string, userId: string) =>
        t.accounts.changeAsAdministrator({
          actorId,
          userId,
          status: UserStatus.Suspended,
          reason: null,
        });
      await expect(change(boss.id, boss.id)).rejects.toEqual(
        code('OWN_ACCOUNT'),
      );
      await expect(change(boss.id, randomUUID())).rejects.toEqual(
        code('NOT_FOUND'),
      );
      boss.row.status = UserStatus.Banned;
      await expect(change(boss.id, id)).rejects.toEqual(code('FORBIDDEN'));
    });

    it('lists with the page shape', async () => {
      await person();
      await expect(
        t.listUsers.execute({}, { page: 1, pageSize: 20 }),
      ).resolves.toMatchObject({ page: 1, pageSize: 20, total: 1 });
    });
  });

  describe('camera consent', () => {
    it('accepts only the current notice, once, and can be withdrawn', async () => {
      const { id } = await person();
      const notice = t.publish(LegalDocumentType.Camera);
      const [terms] = t.db.documents;
      await expect(t.camera.accept(id, terms.id)).rejects.toEqual(
        code('DOCUMENT_NOT_CURRENT'),
      );
      await t.camera.accept(id, notice.id);
      await t.camera.accept(id, notice.id);
      await expect(t.camera.list(id)).resolves.toHaveLength(2);
      expect((await t.getMe.execute(id)).cameraConsent).toBe(true);

      await t.camera.revoke(id);
      expect(t.db.audit.at(-1)?.action).toBe('legal_consent.revoked');
      const entries = t.db.audit.length;
      await t.camera.revoke(id);
      expect(t.db.audit).toHaveLength(entries);
      expect((await t.getMe.execute(id)).cameraConsent).toBe(false);
      // The terms are not affected.
      expect(t.db.consents[0]?.revokedAt).toBeNull();

      await t.camera.accept(id, notice.id);
      await expect(t.camera.list(id)).resolves.toHaveLength(3);
    });

    it.each([
      ['2015-01-01', 'LEGAL_GUARDIAN'],
      ['1990-01-01', 'SELF'],
      [null, 'SELF'],
    ])(
      'decides who accepts from the birth date %s',
      async (birthDate, expected) => {
        const { id } = await person({ birthDate });
        const notice = t.publish(LegalDocumentType.Camera);
        await t.camera.accept(id, notice.id);
        expect(t.db.consents.at(-1)?.acceptedAs).toBe(expected);
      },
    );
  });
});
