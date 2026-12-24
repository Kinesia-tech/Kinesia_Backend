import { beforeEach, describe, expect, it } from 'vitest';
import { PasswordTokenPurpose } from '../../src/modules/auth/domain/password-token.js';
import { ListCurrentDocumentsUseCase } from '../../src/modules/legal/application/list-current-documents.use-case.js';
import { LegalDocumentType } from '../../src/modules/legal/domain/legal-document.js';
import { UserStatus } from '../../src/modules/users/domain/user.js';
import { createAuthFakes } from '../support/auth-fakes.js';

const SECOND = 1000;
const HOUR = 3600 * SECOND;
const DAY = 24 * HOUR;
const adult = {
  firstName: 'Ana',
  lastName: 'Pérez',
  email: 'Ana@Example.com',
  password: 'first-password',
  birthDate: '1990-05-20',
  guardianDeclaration: false,
};
const code = (value: string) =>
  expect.objectContaining({ code: value }) as Error;

describe('auth use cases', () => {
  let t: ReturnType<typeof createAuthFakes>;
  const onlyUser = () => {
    const [user] = t.db.users;
    if (!user) throw new Error('no user');
    return user;
  };
  const tokenOf = (link: string | undefined) =>
    new URL(/https:\S+/.exec(link ?? '')?.[0] ?? '').searchParams.get(
      'token',
    ) ?? '';

  beforeEach(() => {
    t = createAuthFakes();
    t.publish(LegalDocumentType.TermsAndPrivacy);
  });

  describe('register', () => {
    it('creates the student, the consent, the audit entry and the session', async () => {
      const session = await t.register.execute(adult);
      expect(session.user).toMatchObject({
        userCode: expect.stringMatching(/^KIN-/) as string,
        email: 'ana@example.com',
        platformRole: 'USER',
        memberships: [],
        avatarUrl: null,
        cameraConsent: false,
      });
      expect(JSON.stringify(session.user)).not.toContain('hash');
      expect(t.db.consents).toMatchObject([{ acceptedAs: 'SELF' }]);
      expect(t.db.audit).toMatchObject([
        {
          action: 'legal_consent.accepted',
          metadata: { version: '1.0', acceptedAs: 'SELF' },
        },
      ]);
      expect(t.db.refresh).toHaveLength(1);
    });

    it('needs the declaration only for minors', async () => {
      const minor = { ...adult, birthDate: '2013-05-20' };
      await expect(t.register.execute(minor)).rejects.toEqual(
        code('GUARDIAN_DECLARATION_REQUIRED'),
      );
      expect(t.db.users).toHaveLength(0);
      await t.register.execute({ ...minor, guardianDeclaration: true });
      expect(t.db.consents).toMatchObject([{ acceptedAs: 'LEGAL_GUARDIAN' }]);
    });

    it('needs published terms', async () => {
      t.db.documents.length = 0;
      await expect(t.register.execute(adult)).rejects.toEqual(
        code('TERMS_NOT_AVAILABLE'),
      );
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await t.register.execute(adult);
    });

    it('accepts the right password', async () => {
      await expect(t.login.execute(adult)).resolves.toHaveProperty('user');
    });

    it('verifies a password even when the email does not exist', async () => {
      await expect(
        t.login.execute({ ...adult, email: 'no@example.com' }),
      ).rejects.toEqual(code('INVALID_CREDENTIALS'));
      expect(t.verified).toEqual(['decoy']);
    });

    it.each([
      [UserStatus.Suspended, 'ACCOUNT_SUSPENDED'],
      [UserStatus.Banned, 'ACCOUNT_BANNED'],
      [UserStatus.Deleted, 'INVALID_CREDENTIALS'],
    ])('reveals %s only with the right password', async (status, expected) => {
      onlyUser().status = status;
      await expect(t.login.execute(adult)).rejects.toEqual(code(expected));
      await expect(
        t.login.execute({ ...adult, password: 'wrong' }),
      ).rejects.toEqual(code('INVALID_CREDENTIALS'));
    });

    it('rejects the old password if it was reset during the login', async () => {
      const attempt = t.login.execute(adult);
      onlyUser().passwordHash = 'hash:other';
      // The account was read before the change, so the old password matched.
      await expect(attempt).rejects.toEqual(code('INVALID_CREDENTIALS'));
    });
  });

  describe('refresh', () => {
    it('rotates, tolerates 10 seconds and then revokes the family', async () => {
      const { refreshToken: first } = await t.register.execute(adult);
      const { refreshToken: second } = await t.refresh.execute(first);
      t.clock.advance(10 * SECOND);
      const { refreshToken: third } = await t.refresh.execute(first);
      expect(new Set([first, second, third]).size).toBe(3);
      expect(new Set(t.db.refresh.map((row) => row.familyId)).size).toBe(1);

      t.clock.advance(1);
      await expect(t.refresh.execute(first)).rejects.toEqual(
        code('UNAUTHORIZED'),
      );
      await expect(t.refresh.execute(second)).rejects.toEqual(
        code('UNAUTHORIZED'),
      );
      await expect(t.refresh.execute(third)).rejects.toEqual(
        code('UNAUTHORIZED'),
      );
    });

    it('extends the 7 days on every use', async () => {
      let { refreshToken } = await t.register.execute(adult);
      t.clock.advance(6 * DAY);
      ({ refreshToken } = await t.refresh.execute(refreshToken));
      t.clock.advance(6 * DAY);
      ({ refreshToken } = await t.refresh.execute(refreshToken));
      t.clock.advance(7 * DAY);
      await expect(t.refresh.execute(refreshToken)).rejects.toEqual(
        code('UNAUTHORIZED'),
      );
    });

    it.each([undefined, 'unknown'])('rejects %s', async (token) => {
      await expect(t.refresh.execute(token)).rejects.toEqual(
        code('UNAUTHORIZED'),
      );
    });

    it('stops blocked and deleted accounts', async () => {
      const { refreshToken } = await t.register.execute(adult);
      onlyUser().status = UserStatus.Suspended;
      await expect(t.refresh.execute(refreshToken)).rejects.toEqual(
        code('ACCOUNT_SUSPENDED'),
      );
      onlyUser().status = UserStatus.Deleted;
      await expect(t.refresh.execute(refreshToken)).rejects.toEqual(
        code('UNAUTHORIZED'),
      );
    });
  });

  it('logout closes one session, and everywhere closes all', async () => {
    const one = await t.register.execute(adult);
    const two = await t.login.execute(adult);
    const three = await t.login.execute(adult);
    await t.logout.current(undefined);
    await t.logout.current('unknown');
    await t.logout.current(one.refreshToken);
    await expect(t.refresh.execute(one.refreshToken)).rejects.toThrow();
    await t.refresh.execute(two.refreshToken);
    await t.logout.everywhere(onlyUser().id);
    await expect(t.refresh.execute(three.refreshToken)).rejects.toThrow();
  });

  it('authenticates by reading the account every time', async () => {
    const { accessToken } = await t.register.execute(adult);
    await expect(t.authenticate.execute(accessToken)).resolves.toMatchObject({
      email: 'ana@example.com',
    });
    onlyUser().status = UserStatus.Banned;
    await expect(t.authenticate.execute(accessToken)).rejects.toEqual(
      code('ACCOUNT_BANNED'),
    );
    onlyUser().status = UserStatus.Deleted;
    for (const token of [accessToken, 'invalid', 'access:nobody', undefined]) {
      await expect(t.authenticate.execute(token)).rejects.toEqual(
        code('UNAUTHORIZED'),
      );
    }
  });

  it('shows the camera consent of the current notice', async () => {
    await t.register.execute(adult);
    const camera = t.publish(LegalDocumentType.Camera);
    const { id } = onlyUser();
    await expect(t.getMe.execute(id)).resolves.toMatchObject({
      cameraConsent: false,
    });
    await t.terms.accept(id, camera, t.db.consents[0].acceptedAs);
    await expect(t.getMe.execute(id)).resolves.toMatchObject({
      cameraConsent: true,
    });
    await expect(t.getMe.execute('nobody')).rejects.toEqual(
      code('UNAUTHORIZED'),
    );
  });

  describe('password links', () => {
    it('resets once, closes the sessions and cancels the other links', async () => {
      const { refreshToken } = await t.register.execute(adult);
      await t.requestReset.execute('ANA@example.com');
      await t.requestReset.execute('ana@example.com');
      const [first, second] = t.emails.map((email) => tokenOf(email.text));
      const change = { token: first ?? '', newPassword: 'second-password' };
      await t.reset.execute(change);

      await expect(t.refresh.execute(refreshToken)).rejects.toThrow();
      await expect(t.login.execute(adult)).rejects.toThrow();
      await t.login.execute({ ...adult, password: 'second-password' });
      for (const token of [first ?? '', second ?? '', 'unknown']) {
        await expect(t.reset.execute({ ...change, token })).rejects.toEqual(
          code('INVALID_OR_EXPIRED_LINK'),
        );
      }
    });

    it('expires after one hour', async () => {
      await t.register.execute(adult);
      await t.requestReset.execute(adult.email);
      t.clock.advance(HOUR);
      await expect(
        t.reset.execute({
          token: tokenOf(t.emails[0]?.text),
          newPassword: 'second-password',
        }),
      ).rejects.toEqual(code('INVALID_OR_EXPIRED_LINK'));
    });

    it('sends nothing for unknown, deleted or not activated accounts', async () => {
      await t.requestReset.execute('no@example.com');
      await t.register.execute(adult);
      onlyUser().passwordHash = null;
      await t.requestReset.execute(adult.email);
      onlyUser().passwordHash = 'hash:x';
      onlyUser().status = UserStatus.Deleted;
      await t.requestReset.execute(adult.email);
      expect(t.emails).toEqual([]);
    });

    it('activates an account once and saves the consent', async () => {
      await t.register.execute(adult);
      onlyUser().passwordHash = null;
      t.db.consents.length = 0;
      const { Activation, Reset } = PasswordTokenPurpose;
      const link = await t.links.create(onlyUser().id, Activation);
      expect(link).toMatch(/^https:\/\/app\.example\.com\/activate\?token=/);
      const input = { token: tokenOf(link), newPassword: 'chosen-password' };

      // A reset link must not skip the terms.
      const reset = await t.links.create(onlyUser().id, Reset);
      const wrong = { ...input, token: tokenOf(reset) };
      await expect(t.activate.execute(wrong)).rejects.toThrow();
      await expect(t.reset.execute(wrong)).rejects.toEqual(
        code('INVALID_OR_EXPIRED_LINK'),
      );

      t.clock.advance(7 * DAY - 1);
      await t.activate.execute(input);
      expect(t.db.consents).toMatchObject([{ acceptedAs: 'SELF' }]);
      await t.login.execute({ ...adult, password: 'chosen-password' });
      await expect(t.activate.execute(input)).rejects.toEqual(
        code('INVALID_OR_EXPIRED_LINK'),
      );
    });

    it('does not duplicate a consent that is still active', async () => {
      await t.register.execute(adult);
      const [consent] = t.db.consents;
      const terms = await t.terms.getCurrent();
      await t.terms.accept(onlyUser().id, terms, consent.acceptedAs);
      expect(t.db.consents).toHaveLength(1);
    });
  });

  it('lists only the published documents', async () => {
    const list = new ListCurrentDocumentsUseCase(t.documents);
    await expect(list.execute()).resolves.toHaveLength(1);
    t.publish(LegalDocumentType.Camera);
    await expect(list.execute()).resolves.toHaveLength(2);
  });
});
