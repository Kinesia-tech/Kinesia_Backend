import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type Institution,
  InstitutionStatus,
} from '../../src/modules/institutions/domain/institution.js';
import { MembershipStatus } from '../../src/modules/institutions/domain/membership.js';
import { LegalDocumentType } from '../../src/modules/legal/domain/legal-document.js';
import {
  EmailTakenError,
  type User,
  UserStatus,
} from '../../src/modules/users/domain/user.js';
import { MembershipRole } from '../../src/shared/domain/membership-role.js';
import { createAuthFakes } from '../support/auth-fakes.js';
import { IMAGES } from '../support/images.js';

const ADMIN = 'general-administrator';
const PASSWORD = 'first-password';
const DAY = 24 * 60 * 60 * 1000;
const tokenOf = (url: string) => new URL(url).searchParams.get('token') ?? '';
const code = (value: string) =>
  expect.objectContaining({ code: value }) as Error;

describe('institution use cases', () => {
  let t: ReturnType<typeof createAuthFakes>;

  const person = async (changes: Partial<User> = {}) => {
    const email = `${randomUUID()}@example.com`;
    await t.register.execute({
      firstName: 'Ana',
      lastName: 'Pérez',
      email,
      password: PASSWORD,
      birthDate: '1990-05-20',
      guardianDeclaration: false,
    });
    const row = t.db.users.find((user) => user.email === email)!;
    return Object.assign(row, changes);
  };
  const school = async (adminEmail = `${randomUUID()}@school.edu`) => {
    const created = await t.institutions.create({
      actorId: ADMIN,
      name: 'Colegio Sol',
      contactEmail: 'Info@School.edu',
      adminEmail,
      adminName: 'Rectoría',
    });
    const administrator = t.db.users.find((user) => user.email === adminEmail)!;
    return { ...created, id: created.institution.id, administrator };
  };
  const setStatus = (institution: Institution, status: InstitutionStatus) =>
    t.institutions.changeStatus({
      actorId: ADMIN,
      institutionId: institution.id,
      status,
      reason: null,
    });
  const enrollStudent = (institutionId: string, userId: string) =>
    t.schools.memberships.push({
      id: randomUUID(),
      institutionId,
      userId,
      role: MembershipRole.Student,
      status: MembershipStatus.Active,
      joinedAt: t.clock.now(),
      endedAt: null,
    });
  const actions = () => t.db.audit.map((entry) => entry.action);

  beforeEach(() => {
    t = createAuthFakes();
    t.publish(LegalDocumentType.TermsAndPrivacy);
  });

  describe('create', () => {
    it('creates the account without a password, and the link activates it', async () => {
      const { institution, activationUrl, administrator } = await school();
      expect(institution).toMatchObject({
        code: expect.stringMatching(/^INS-/) as string,
        contactEmail: 'info@school.edu',
      });
      expect(administrator).toMatchObject({
        firstName: 'Rectoría',
        lastName: null,
        passwordHash: null,
      });
      expect(t.emails.at(-1)).toMatchObject({
        to: administrator.email,
        text: expect.stringContaining(activationUrl!) as string,
      });
      await t.activate.execute({
        token: tokenOf(activationUrl!),
        newPassword: PASSWORD,
      });
      const { user } = await t.login.execute({
        email: administrator.email,
        password: PASSWORD,
      });
      expect(user.memberships).toMatchObject([
        {
          role: 'INSTITUTION_ADMIN',
          institution: { id: institution.id, status: 'ACTIVE', logoUrl: null },
        },
      ]);
      expect(JSON.stringify(t.db.audit)).not.toContain(tokenOf(activationUrl!));
    });

    it('adds the membership to an existing account, without a link', async () => {
      const { email, id } = await person();
      const people = t.db.users.length;
      const { activationUrl, administrator } = await school(email);
      expect(activationUrl).toBeNull();
      expect(administrator).toMatchObject({ id, firstName: 'Ana' });
      expect(t.db.users).toHaveLength(people);
      expect(t.emails.at(-1)?.text).not.toContain('token=');
    });

    it.each([UserStatus.Suspended, UserStatus.Banned, UserStatus.Deleted])(
      'rejects an account that is %s',
      async (status) => {
        const { email } = await person({ status });
        await expect(school(email)).rejects.toEqual(code('ACCOUNT_NOT_ACTIVE'));
        expect(t.schools.institutions).toHaveLength(0);
      },
    );

    it('uses the account of someone who registers at the same moment', async () => {
      const { email, id } = await person();
      vi.spyOn(t.users, 'findByEmail').mockResolvedValueOnce(null);
      const { activationUrl } = await school(email);
      expect(activationUrl).toBeNull();
      expect(t.schools.memberships).toMatchObject([{ userId: id }]);
    });

    it('does not hide an email error it cannot explain', async () => {
      vi.spyOn(t.users, 'create').mockRejectedValue(new EmailTakenError());
      await expect(school()).rejects.toEqual(code('EMAIL_TAKEN'));
      vi.spyOn(t.users, 'create').mockRejectedValue(new Error('down'));
      await expect(school()).rejects.toThrow('down');
    });
  });

  describe('activation link', () => {
    it('replaces the earlier one until the account is activated', async () => {
      const { id, activationUrl } = await school();
      const next = await t.administrators.renewActivationLink(ADMIN, id);
      const activate = (url: string) =>
        t.activate.execute({ token: tokenOf(url), newPassword: PASSWORD });
      await expect(activate(activationUrl!)).rejects.toEqual(
        code('INVALID_OR_EXPIRED_LINK'),
      );
      await activate(next);
      await expect(
        t.administrators.renewActivationLink(ADMIN, id),
      ).rejects.toEqual(code('ALREADY_ACTIVATED'));
    });

    it('works again after the first one expired', async () => {
      const { id, activationUrl } = await school();
      t.clock.advance(7 * DAY);
      await expect(
        t.activate.execute({
          token: tokenOf(activationUrl!),
          newPassword: PASSWORD,
        }),
      ).rejects.toEqual(code('INVALID_OR_EXPIRED_LINK'));
      const next = await t.administrators.renewActivationLink(ADMIN, id);
      await t.activate.execute({ token: tokenOf(next), newPassword: PASSWORD });
    });

    it('is not given for a blocked account or an institution that is not there', async () => {
      const { id, institution, administrator } = await school();
      administrator.status = UserStatus.Banned;
      await expect(
        t.administrators.renewActivationLink(ADMIN, id),
      ).rejects.toEqual(code('ALREADY_ACTIVATED'));
      await setStatus(institution, InstitutionStatus.Deleted);
      await expect(
        t.administrators.renewActivationLink(ADMIN, id),
      ).rejects.toEqual(code('INSTITUTION_DELETED'));
      await expect(
        t.administrators.renewActivationLink(ADMIN, randomUUID()),
      ).rejects.toEqual(code('NOT_FOUND'));
    });
  });

  describe('update and status', () => {
    it('changes only what is different, and audits only the names of the fields', async () => {
      const { id } = await school();
      const before = t.db.audit.length;
      await t.institutions.update(ADMIN, id, {
        contactEmail: 'INFO@school.edu',
      });
      expect(t.db.audit).toHaveLength(before);
      const updated = await t.institutions.update(ADMIN, id, { name: 'Luna' });
      expect(updated).toMatchObject({
        name: 'Luna',
        contactEmail: 'info@school.edu',
      });
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'institution.updated',
        institutionId: id,
        metadata: { fields: ['name'] },
      });
    });

    it('a deleted institution can only come back', async () => {
      const { id, institution } = await school();
      await setStatus(institution, InstitutionStatus.Suspended);
      await setStatus(institution, InstitutionStatus.Deleted);
      const total = t.db.audit.length;
      await setStatus(institution, InstitutionStatus.Deleted);
      expect(t.db.audit).toHaveLength(total);
      await expect(
        setStatus(institution, InstitutionStatus.Suspended),
      ).rejects.toEqual(code('INSTITUTION_DELETED'));
      await expect(
        t.institutions.update(ADMIN, id, { name: 'X' }),
      ).rejects.toEqual(code('INSTITUTION_DELETED'));
      await setStatus(institution, InstitutionStatus.Active);
      expect(actions().slice(-3)).toEqual([
        'institution.suspended',
        'institution.deleted',
        'institution.reactivated',
      ]);
      await expect(
        setStatus(
          { ...institution, id: randomUUID() },
          InstitutionStatus.Active,
        ),
      ).rejects.toEqual(code('NOT_FOUND'));
    });
  });

  describe('administrators', () => {
    const add = (institutionId: string, email: string) =>
      t.administrators.add({
        actorId: ADMIN,
        institutionId,
        email,
        name: 'Coordinación',
      });
    const remove = (institutionId: string, membershipId: string) =>
      t.administrators.remove(ADMIN, institutionId, membershipId);
    const newEmail = () => `${randomUUID()}@school.edu`;

    it('adds a new account with a link, or an existing one without it', async () => {
      const { id, administrator } = await school();
      const email = newEmail();
      const created = await add(id, email);
      expect(created).toMatchObject({
        activationUrl: expect.stringContaining('/activate?token=') as string,
        administrator: {
          email,
          firstName: 'Coordinación',
          pendingActivation: true,
        },
      });
      expect(t.emails.at(-1)).toMatchObject({ to: email });
      const existing = await person();
      const added = await add(id, existing.email);
      expect(added).toMatchObject({
        activationUrl: null,
        administrator: { firstName: 'Ana', pendingActivation: false },
      });
      expect(
        (await t.administrators.list(id)).map((item) => item.email),
      ).toEqual([administrator.email, email, existing.email]);
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'membership.started',
        actorUserId: ADMIN,
        institutionId: id,
        metadata: { role: 'INSTITUTION_ADMIN' },
      });
    });

    it('rejects who already has a role there, or cannot log in', async () => {
      const { id, administrator } = await school();
      const teacher = await person();
      await t.teachers.appoint(ADMIN, id, teacher.userCode);
      const student = await person();
      enrollStudent(id, student.id);
      const banned = await person({ status: UserStatus.Banned });
      for (const [email, expected] of [
        [administrator.email, 'ALREADY_MEMBER'],
        [teacher.email, 'ALREADY_MEMBER'],
        [student.email, 'ACTIVE_STUDENT'],
        [banned.email, 'ACCOUNT_NOT_ACTIVE'],
      ] as const) {
        await expect(add(id, email)).rejects.toEqual(code(expected));
      }
      await expect(add(randomUUID(), newEmail())).rejects.toEqual(
        code('NOT_FOUND'),
      );
      await expect(t.administrators.list(randomUUID())).rejects.toEqual(
        code('NOT_FOUND'),
      );
    });

    it('removes one while another active account stays', async () => {
      const { id, administrator, institution } = await school();
      const [first] = await t.administrators.list(id);
      await expect(remove(id, first.membershipId)).rejects.toEqual(
        code('LAST_INSTITUTION_ADMIN'),
      );
      const other = await person();
      const { administrator: second } = await add(id, other.email);
      other.status = UserStatus.Banned;
      await expect(remove(id, first.membershipId)).rejects.toEqual(
        code('LAST_INSTITUTION_ADMIN'),
      );
      other.status = UserStatus.Active;
      await remove(id, first.membershipId);
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'membership.ended',
        metadata: { userId: administrator.id, reason: 'ADMINISTRATOR_REMOVED' },
      });
      const another = await school();
      const teacher = await person();
      const appointed = await t.teachers.appoint(ADMIN, id, teacher.userCode);
      for (const [at, membershipId] of [
        [id, first.membershipId],
        [id, appointed.membershipId],
        [another.id, second.membershipId],
      ] as const) {
        await expect(remove(at, membershipId)).rejects.toEqual(
          code('NOT_FOUND'),
        );
      }
      await setStatus(institution, InstitutionStatus.Deleted);
      await expect(remove(id, second.membershipId)).rejects.toEqual(
        code('INSTITUTION_DELETED'),
      );
    });

    it('asks whose link it is when several accounts are waiting', async () => {
      const { id } = await school();
      const { administrator } = await add(id, newEmail());
      const renew = (membershipId?: string) =>
        t.administrators.renewActivationLink(ADMIN, id, membershipId);
      await expect(renew()).rejects.toEqual(
        code('SEVERAL_PENDING_ADMINISTRATORS'),
      );
      await renew(administrator.membershipId);
      expect(t.emails.at(-1)?.to).toBe(administrator.email);
      await expect(renew(randomUUID())).rejects.toEqual(code('NOT_FOUND'));
      const active = await person();
      const added = await add(id, active.email);
      await expect(renew(added.administrator.membershipId)).rejects.toEqual(
        code('ALREADY_ACTIVATED'),
      );
    });

    it('a deleted institution needs an administrator before it comes back', async () => {
      const { email, id: userId } = await person();
      const { id, institution } = await school(email);
      await setStatus(institution, InstitutionStatus.Deleted);
      await t.accounts.deleteOwn(userId, PASSWORD);
      await expect(
        setStatus(institution, InstitutionStatus.Active),
      ).rejects.toEqual(code('INSTITUTION_WITHOUT_ADMIN'));
      await add(id, newEmail());
      await setStatus(institution, InstitutionStatus.Active);
    });
  });

  describe('access', () => {
    const enter = (
      userId: string,
      institutionId: string,
      ...roles: MembershipRole[]
    ) =>
      t.access.authorize(
        { id: userId, platformRole: 'USER' },
        institutionId,
        roles,
      );
    const { InstitutionAdmin, Teacher, Student } = MembershipRole;

    it('gives a person a different role in each institution', async () => {
      const [one, two, three] = [
        await school(),
        await school(),
        await school(),
      ];
      const { id, userCode } = await person();
      await t.teachers.appoint(ADMIN, one.id, userCode);
      enrollStudent(two.id, id);
      await enter(id, one.id, Teacher);
      await enter(id, two.id, Teacher, Student);
      await expect(enter(id, two.id, Teacher)).rejects.toEqual(
        code('FORBIDDEN'),
      );
      await expect(
        enter(id, three.id, InstitutionAdmin, Teacher, Student),
      ).rejects.toEqual(code('NOT_FOUND'));
    });

    it('suspension reaches only the members of that institution', async () => {
      const [one, two] = [await school(), await school()];
      const { id, userCode } = await person();
      await t.teachers.appoint(ADMIN, one.id, userCode);
      await t.teachers.appoint(ADMIN, two.id, userCode);
      await setStatus(one.institution, InstitutionStatus.Suspended);
      await expect(enter(id, one.id, Teacher)).rejects.toEqual(
        code('INSTITUTION_SUSPENDED'),
      );
      await enter(id, two.id, Teacher);
      // Outsiders do not even learn that it is suspended.
      await expect(
        enter(two.administrator.id, one.id, InstitutionAdmin),
      ).rejects.toEqual(code('NOT_FOUND'));
    });

    it('lets the general administrator in, except when it is deleted', async () => {
      const { id, institution } = await school();
      const enterAsAdmin = () =>
        t.access.authorize({ id: ADMIN, platformRole: 'ADMIN' }, id, []);
      await setStatus(institution, InstitutionStatus.Suspended);
      await enterAsAdmin();
      await setStatus(institution, InstitutionStatus.Deleted);
      await expect(enterAsAdmin()).rejects.toEqual(code('NOT_FOUND'));
    });
  });

  describe('teachers', () => {
    it('appoints, removes and brings back the same membership', async () => {
      const { id, administrator } = await school();
      const { userCode, email, id: userId } = await person();
      const appoint = () => t.teachers.appoint(administrator.id, id, userCode);
      const first = await appoint();
      expect(first).toEqual({
        membershipId: first.membershipId,
        role: 'TEACHER',
        joinedAt: t.clock.now(),
        userCode,
        firstName: 'Ana',
        lastName: 'Pérez',
      });
      expect(t.emails.at(-1)?.to).toBe(email);
      await expect(appoint()).rejects.toEqual(code('ALREADY_MEMBER'));

      const joinedAt = t.clock.now();
      t.clock.advance(DAY);
      await t.teachers.remove(administrator.id, id, first.membershipId);
      await expect(
        t.teachers.remove(administrator.id, id, first.membershipId),
      ).rejects.toEqual(code('NOT_FOUND'));
      t.clock.advance(DAY);
      const second = await appoint();
      expect(second).toMatchObject({
        membershipId: first.membershipId,
        joinedAt: t.clock.now(),
      });
      const history = t.db.audit.filter(
        (entry) => entry.entityId === first.membershipId,
      );
      expect(history).toMatchObject([
        { action: 'membership.started', metadata: { returning: false } },
        {
          action: 'membership.ended',
          metadata: { userId, joinedAt, reason: 'TEACHER_REMOVED' },
        },
        { action: 'membership.started', metadata: { returning: true } },
      ]);
    });

    it('rejects students, administrators, blocked and unknown people', async () => {
      const { id, administrator } = await school();
      const appoint = (userCode: string) =>
        t.teachers.appoint(ADMIN, id, userCode);
      const student = await person();
      enrollStudent(id, student.id);
      await expect(appoint(student.userCode)).rejects.toEqual(
        code('ACTIVE_STUDENT'),
      );
      await expect(appoint(administrator.userCode)).rejects.toEqual(
        code('ALREADY_MEMBER'),
      );
      const banned = await person({ status: UserStatus.Banned });
      for (const userCode of [banned.userCode, 'KIN-AAAAAA']) {
        await expect(appoint(userCode)).rejects.toEqual(
          code('PERSON_NOT_FOUND'),
        );
      }
      const free = await person();
      await expect(
        t.teachers.appoint(ADMIN, randomUUID(), free.userCode),
      ).rejects.toEqual(code('NOT_FOUND'));
    });

    it('removes only teachers, and only of that institution', async () => {
      const [one, two] = [await school(), await school()];
      const { userCode } = await person();
      const teacher = await t.teachers.appoint(ADMIN, one.id, userCode);
      const administration = t.schools.memberships.find(
        (row) => row.userId === one.administrator.id,
      )!;
      for (const [institutionId, membershipId] of [
        [two.id, teacher.membershipId],
        [one.id, administration.id],
      ] as const) {
        await expect(
          t.teachers.remove(ADMIN, institutionId, membershipId),
        ).rejects.toEqual(code('NOT_FOUND'));
      }
      expect(t.schools.memberships.every((row) => row.endedAt === null)).toBe(
        true,
      );
    });
  });

  describe('deleting an account', () => {
    const remove = (userId: string) => t.accounts.deleteOwn(userId, PASSWORD);

    it('ends its memberships and says why in the audit log', async () => {
      const [one, two] = [await school(), await school()];
      const { id, userCode } = await person();
      await t.teachers.appoint(ADMIN, one.id, userCode);
      enrollStudent(two.id, id);
      await remove(id);
      const mine = t.schools.memberships.filter((row) => row.userId === id);
      expect(mine.map((row) => row.status)).toEqual(['REMOVED', 'REMOVED']);
      expect(
        t.db.audit
          .filter((entry) => entry.action === 'membership.ended')
          .map((entry) => entry.metadata.reason),
      ).toEqual(['ACCOUNT_DELETED', 'ACCOUNT_DELETED']);
    });

    it('is rejected for the last administrator of an institution', async () => {
      const { email, id } = await person();
      const { id: institutionId, institution } = await school(email);
      await expect(remove(id)).rejects.toEqual(code('LAST_INSTITUTION_ADMIN'));

      const other = await person({ status: UserStatus.Suspended });
      enrollStudent(institutionId, other.id);
      t.schools.memberships.at(-1)!.role = MembershipRole.InstitutionAdmin;
      // Someone who cannot log in cannot take over.
      await expect(remove(id)).rejects.toEqual(code('LAST_INSTITUTION_ADMIN'));
      other.status = UserStatus.Active;
      await remove(id);
      await expect(remove(other.id)).rejects.toEqual(
        code('LAST_INSTITUTION_ADMIN'),
      );
      await setStatus(institution, InstitutionStatus.Deleted);
      await remove(other.id);
    });
  });

  describe('own institution', () => {
    const upload = async (institutionId: string) => {
      const { key } = await t.institutionProfile.startLogoUpload(
        institutionId,
        { contentType: 'image/png', sizeBytes: 10 },
      );
      t.files.set(key, { body: IMAGES['image/png'], contentType: 'image/png' });
      return key;
    };

    it('changes and deletes the logo, and shows it in Me', async () => {
      const { id, administrator } = await school();
      const change = (key: string | null) =>
        t.institutionProfile.changeLogo(administrator.id, id, key);
      const first = await upload(id);
      expect(first.startsWith(`logos/${id}/`)).toBe(true);
      await change(first);
      expect(
        (await t.getMe.execute(administrator.id)).memberships,
      ).toMatchObject([
        { institution: { logoUrl: `https://get/${first}?ttl=900` } },
      ]);
      const audited = t.db.audit.length;
      await change(first);
      expect(t.db.audit).toHaveLength(audited);
      expect(t.files.has(first)).toBe(true);
      const second = await upload(id);
      await change(second);
      expect(t.files.has(first)).toBe(false);
      expect(await change(null)).toMatchObject({ logoUrl: null });
      expect(t.files.size).toBe(0);
    });

    it("rejects another institution's file and leaves it alone", async () => {
      const [one, two] = [await school(), await school()];
      const key = await upload(one.id);
      await expect(
        t.institutionProfile.changeLogo(ADMIN, two.id, key),
      ).rejects.toEqual(code('VALIDATION_ERROR'));
      expect(t.files.has(key)).toBe(true);
    });

    it('reads one, all and its members', async () => {
      const { id } = await school();
      const view = await t.institutionProfile.get(id);
      expect(view).toMatchObject({ id, name: 'Colegio Sol', logoUrl: null });
      expect(view).not.toHaveProperty('logoKey');
      const page = { page: 1, pageSize: 20 };
      expect(await t.institutionProfile.list({}, page)).toEqual({
        items: [view],
        total: 1,
        ...page,
      });
      expect(await t.institutionProfile.listMembers(id, {}, page)).toEqual({
        items: [],
        total: 0,
        ...page,
      });
      for (const attempt of [
        () => t.institutionProfile.get(randomUUID()),
        () => t.institutionProfile.changeLogo(ADMIN, randomUUID(), null),
      ]) {
        await expect(attempt()).rejects.toEqual(code('NOT_FOUND'));
      }
    });

    it('a deleted institution disappears from Me; a suspended one stays', async () => {
      const { institution, administrator } = await school();
      const mine = async () =>
        (await t.getMe.execute(administrator.id)).memberships;
      await setStatus(institution, InstitutionStatus.Suspended);
      expect(await mine()).toMatchObject([
        { institution: { status: 'SUSPENDED' } },
      ]);
      await setStatus(institution, InstitutionStatus.Deleted);
      expect(await mine()).toEqual([]);
      await setStatus(institution, InstitutionStatus.Active);
      expect(await mine()).toHaveLength(1);
    });
  });
});
