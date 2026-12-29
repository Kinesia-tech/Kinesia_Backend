import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Actor } from '../../src/modules/institutions/application/institution-access.service.js';
import { InstitutionStatus } from '../../src/modules/institutions/domain/institution.js';
import { LegalDocumentType } from '../../src/modules/legal/domain/legal-document.js';
import { type User, UserStatus } from '../../src/modules/users/domain/user.js';
import { createAuthFakes } from '../support/auth-fakes.js';

const ROOT: Actor = { id: 'general-administrator', platformRole: 'ADMIN' };
const PASSWORD = 'first-password';
const PAGE = { page: 1, pageSize: 20 };
const code = (value: string) =>
  expect.objectContaining({ code: value }) as Error;

describe('classroom use cases', () => {
  let t: ReturnType<typeof createAuthFakes>;

  const as = (user: User): Actor => ({ id: user.id, platformRole: 'USER' });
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
  const school = async () => {
    const admin = await person();
    const { institution } = await t.institutions.create({
      actorId: ROOT.id,
      name: 'Colegio Sol',
      contactEmail: 'info@school.edu',
      adminEmail: admin.email,
      adminName: 'Rectoría',
    });
    return { id: institution.id, admin: as(admin) };
  };
  const teacher = async (institutionId: string) => {
    const user = await person();
    const { membershipId } = await t.teachers.appoint(
      ROOT.id,
      institutionId,
      user.userCode,
    );
    return { user, actor: as(user), membershipId };
  };
  const classroom = (at: { id: string; admin: Actor }, actor = at.admin) =>
    t.classrooms.create(actor, at.id, { name: '5A', description: null });
  const join = (user: User, room: { code: string }) =>
    t.classroomRequests.askToJoin(user.id, room.code, null);
  const enter = async (user: User, room: { code: string }) => {
    const { id } = await join(user, room);
    await t.classroomRequests.approve(ROOT, id);
    return t.rooms.enrollments.at(-1)!;
  };
  const leave = (user: User, room: { id: string }) =>
    t.classroomRequests.askToLeave(user.id, room.id, null);
  const membershipOf = (user: User) =>
    t.schools.memberships.find((row) => row.userId === user.id);
  const statusOf = (requestId: string) =>
    t.rooms.requests.find((row) => row.id === requestId)?.status;
  const setInstitution = (id: string, status: InstitutionStatus) =>
    t.institutions.changeStatus({
      actorId: ROOT.id,
      institutionId: id,
      status,
      reason: null,
    });

  beforeEach(() => {
    t = createAuthFakes();
    t.publish(LegalDocumentType.TermsAndPrivacy);
  });

  describe('managing classrooms', () => {
    it('a teacher who creates one teaches it; the institution starts without teachers', async () => {
      const at = await school();
      const { actor, membershipId } = await teacher(at.id);
      const own = await classroom(at, actor);
      expect(own).toMatchObject({
        code: expect.stringMatching(/^CLS-/) as string,
        teachers: [{ membershipId }],
      });
      const other = await classroom(at);
      expect(other.teachers).toEqual([]);
      expect((await classroom(at, ROOT)).teachers).toEqual([]);

      const list = async (who: Actor) =>
        (
          await t.classrooms.list(who, { institutionId: at.id }, PAGE)
        ).items.map((item) => item.id);
      expect(await list(actor)).toEqual([own.id]);
      expect(await list(at.admin)).toHaveLength(3);
      const outsider = as(await person());
      await expect(list(outsider)).rejects.toEqual(code('NOT_FOUND'));
      await expect(classroom(at, outsider)).rejects.toEqual(code('NOT_FOUND'));
    });

    it('audits only real changes', async () => {
      const at = await school();
      const room = await classroom(at);
      const total = t.db.audit.length;
      await t.classrooms.update(at.admin, room.id, { name: '5A' });
      expect(t.db.audit).toHaveLength(total);
      expect(
        await t.classrooms.update(at.admin, room.id, { description: 'Tarde' }),
      ).toMatchObject({ name: '5A', description: 'Tarde' });
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'classroom.updated',
        institutionId: at.id,
        metadata: { fields: ['description'] },
      });
    });

    it('archives once, without students, and cancels the pending requests', async () => {
      const at = await school();
      const room = await classroom(at);
      const student = await person();
      const enrollment = await enter(student, room);
      const archive = () => t.classrooms.archive(at.admin, room.id);
      await expect(archive()).rejects.toEqual(code('CLASSROOM_HAS_STUDENTS'));
      await t.classrooms.removeStudent(at.admin, room.id, enrollment.id);
      const pending = await join(await person(), room);
      await archive();
      expect(statusOf(pending.id)).toBe('CANCELLED');
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'classroom.archived',
        metadata: { cancelledRequests: 1 },
      });
      const total = t.db.audit.length;
      await archive();
      expect(t.db.audit).toHaveLength(total);
      await expect(
        t.classrooms.update(at.admin, room.id, { name: 'X' }),
      ).rejects.toEqual(code('CLASSROOM_ARCHIVED'));
      await expect(
        t.classrooms.setTeachers(at.admin, room.id, []),
      ).rejects.toEqual(code('CLASSROOM_ARCHIVED'));
      await expect(join(student, room)).rejects.toEqual(
        code('CLASSROOM_CODE_NOT_FOUND'),
      );
    });

    it('only the institution changes the teachers, and only among its own', async () => {
      const [at, elsewhere] = [await school(), await school()];
      const [one, two] = [await teacher(at.id), await teacher(at.id)];
      const foreign = await teacher(elsewhere.id);
      const room = await classroom(at, one.actor);
      const set = (actor: Actor, ids: string[]) =>
        t.classrooms.setTeachers(actor, room.id, ids);
      await expect(set(one.actor, [])).rejects.toEqual(code('FORBIDDEN'));
      const administrator = t.schools.memberships.find(
        (row) => row.userId === at.admin.id,
      )!;
      for (const id of [foreign.membershipId, administrator.id, randomUUID()]) {
        await expect(set(at.admin, [id])).rejects.toEqual(
          code('VALIDATION_ERROR'),
        );
      }
      const changed = await set(at.admin, [two.membershipId]);
      expect(changed.teachers).toMatchObject([
        { membershipId: two.membershipId },
      ]);
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'classroom.teachers_changed',
        metadata: { added: [two.membershipId], removed: [one.membershipId] },
      });
      const total = t.db.audit.length;
      await set(at.admin, [two.membershipId]);
      expect(t.db.audit).toHaveLength(total);
      await set(at.admin, [one.membershipId, two.membershipId]);
      expect((await set(at.admin, [])).teachers).toEqual([]);
    });
  });

  describe('access', () => {
    it('depends on the classroom, not only on the institution', async () => {
      const at = await school();
      const [one, two] = [await teacher(at.id), await teacher(at.id)];
      const room = await classroom(at, one.actor);
      const student = await person();
      const neighbour = await person();
      await enter(student, room);
      await enter(neighbour, await classroom(at));
      const enterAs = (actor: Actor) =>
        t.classroomAccess.authorize(actor, room.id, 'STAFF');
      for (const actor of [one.actor, at.admin, ROOT]) {
        expect(await enterAs(actor)).toMatchObject({ id: room.id });
      }
      await expect(enterAs(as(student))).rejects.toEqual(code('FORBIDDEN'));
      const missing = await t.classroomAccess
        .authorize(ROOT, randomUUID(), 'STAFF')
        .catch((error: unknown) => error);
      for (const actor of [
        two.actor,
        as(neighbour),
        as(await person()),
        (await school()).admin,
      ]) {
        // The very same answer as for a classroom that does not exist.
        await expect(enterAs(actor)).rejects.toEqual(missing);
      }
      await setInstitution(at.id, InstitutionStatus.Suspended);
      await expect(enterAs(one.actor)).rejects.toEqual(
        code('INSTITUTION_SUSPENDED'),
      );
      expect(await enterAs(ROOT)).toMatchObject({ id: room.id });
    });

    it('ends when the teacher leaves the classroom or the institution', async () => {
      const at = await school();
      const one = await teacher(at.id);
      const rooms = [
        await classroom(at, one.actor),
        await classroom(at, one.actor),
      ];
      await t.classrooms.setTeachers(at.admin, rooms[0].id, []);
      const enterAs = (index: number) =>
        t.classroomAccess.authorize(one.actor, rooms[index].id, 'STAFF');
      await expect(enterAs(0)).rejects.toEqual(code('NOT_FOUND'));
      await enterAs(1);
      await t.teachers.remove(at.admin.id, at.id, one.membershipId);
      await expect(enterAs(1)).rejects.toEqual(code('NOT_FOUND'));
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'membership.ended',
        metadata: { classrooms: { taught: [rooms[1].id], studied: [] } },
      });
      // Being appointed again does not give the classrooms back.
      await t.teachers.appoint(at.admin.id, at.id, one.user.userCode);
      await expect(enterAs(1)).rejects.toEqual(code('NOT_FOUND'));
    });
  });

  describe('asking to join', () => {
    it('waits for the answer, and approving creates membership and enrollment', async () => {
      const at = await school();
      const one = await teacher(at.id);
      const room = await classroom(at, one.actor);
      const student = await person();
      const request = await join(student, room);
      expect(membershipOf(student)).toBeUndefined();
      await expect(join(student, room)).rejects.toEqual(
        code('REQUEST_ALREADY_PENDING'),
      );
      const approved = await t.classroomRequests.approve(one.actor, request.id);
      expect(approved).toMatchObject({ status: 'APPROVED' });
      expect(membershipOf(student)).toMatchObject({
        role: 'STUDENT',
        status: 'ACTIVE',
      });
      expect(t.rooms.enrollments).toHaveLength(1);
      expect(t.db.audit.slice(-3).map((entry) => entry.action)).toEqual([
        'request.approved',
        'membership.started',
        'enrollment.started',
      ]);
      await expect(
        t.classroomRequests.approve(one.actor, request.id),
      ).rejects.toEqual(code('REQUEST_ALREADY_RESOLVED'));
      await expect(join(student, room)).rejects.toEqual(
        code('ALREADY_ENROLLED'),
      );
    });

    it('answers the same for every code that does not work', async () => {
      const at = await school();
      const room = await classroom(at);
      const student = await person();
      const unknown = await join(student, { code: 'CLS-AAAAAA' }).catch(
        (error: unknown) => error,
      );
      expect(unknown).toEqual(code('CLASSROOM_CODE_NOT_FOUND'));
      for (const status of [
        InstitutionStatus.Suspended,
        InstitutionStatus.Deleted,
      ]) {
        await setInstitution(at.id, status);
        await expect(join(student, room)).rejects.toEqual(unknown);
      }
    });

    it('is not for who teaches or manages there, but it is elsewhere', async () => {
      const [at, elsewhere] = [await school(), await school()];
      const one = await teacher(at.id);
      const room = await classroom(at);
      const admin = t.db.users.find((user) => user.id === at.admin.id)!;
      for (const user of [one.user, admin]) {
        await expect(join(user, room)).rejects.toEqual(
          code('STAFF_CANNOT_JOIN'),
        );
      }
      await enter(one.user, await classroom(elsewhere));
    });

    it('becoming staff cancels the pending requests there, not elsewhere', async () => {
      const [at, elsewhere] = [await school(), await school()];
      const user = await person();
      const here = await join(user, await classroom(at));
      const there = await join(user, await classroom(elsewhere));
      await t.teachers.appoint(at.admin.id, at.id, user.userCode);
      expect([statusOf(here.id), statusOf(there.id)]).toEqual([
        'CANCELLED',
        'PENDING',
      ]);
    });

    it('checks the role again when approving', async () => {
      const at = await school();
      const user = await person();
      const request = await join(user, await classroom(at));
      await t.teachers.appoint(at.admin.id, at.id, user.userCode);
      // As if it had not been cancelled.
      t.rooms.requests[0].status = 'PENDING' as never;
      await expect(
        t.classroomRequests.approve(at.admin, request.id),
      ).rejects.toEqual(code('STAFF_CANNOT_JOIN'));
      expect(t.rooms.enrollments).toHaveLength(0);
    });

    it('can be sent again after being rejected or cancelled', async () => {
      const at = await school();
      const room = await classroom(at);
      const student = await person();
      const first = await join(student, room);
      await t.classroomRequests.reject(at.admin, first.id);
      const second = await join(student, room);
      await t.classroomRequests.cancel(student.id, second.id);
      const third = await join(student, room);
      expect([first, second, third].map(({ id }) => statusOf(id))).toEqual([
        'REJECTED',
        'CANCELLED',
        'PENDING',
      ]);
      expect(membershipOf(student)).toBeUndefined();
      await expect(
        t.classroomRequests.cancel(student.id, second.id),
      ).rejects.toEqual(code('REQUEST_ALREADY_RESOLVED'));
    });

    it.each([UserStatus.Suspended, UserStatus.Banned, UserStatus.Deleted])(
      'does not let in an account that is %s, but it can be rejected',
      async (status) => {
        const at = await school();
        const student = await person();
        const request = await join(student, await classroom(at));
        student.status = status;
        await expect(
          t.classroomRequests.approve(at.admin, request.id),
        ).rejects.toEqual(code('ACCOUNT_NOT_ACTIVE'));
        expect(statusOf(request.id)).toBe('PENDING');
        await t.classroomRequests.reject(at.admin, request.id);
        await expect(
          t.classroomRequests.askToJoin(student.id, 'CLS-AAAAAA', null),
        ).rejects.toEqual(code('ACCOUNT_NOT_ACTIVE'));
      },
    );

    it('is answered only by who manages that classroom', async () => {
      const at = await school();
      const other = await teacher(at.id);
      const student = await person();
      const request = await join(student, await classroom(at));
      const missing = await t.classroomRequests
        .approve(ROOT, randomUUID())
        .catch((error: unknown) => error);
      expect(missing).toEqual(code('NOT_FOUND'));
      for (const actor of [other.actor, as(student), (await school()).admin]) {
        await expect(
          t.classroomRequests.approve(actor, request.id),
        ).rejects.toEqual(missing);
      }
      await expect(
        t.classroomRequests.cancel(other.user.id, request.id),
      ).rejects.toEqual(missing);
      expect(statusOf(request.id)).toBe('PENDING');
    });

    it('loses to another answer that arrives first', async () => {
      const at = await school();
      const request = await join(await person(), await classroom(at));
      vi.spyOn(t.requestRepository, 'resolve').mockResolvedValueOnce(false);
      await expect(
        t.classroomRequests.approve(at.admin, request.id),
      ).rejects.toEqual(code('REQUEST_ALREADY_RESOLVED'));
      expect(t.rooms.enrollments).toHaveLength(0);
    });
  });

  describe('leaving', () => {
    it('waits for the answer; the last classroom also ends the membership', async () => {
      const at = await school();
      const [one, two] = [await classroom(at), await classroom(at)];
      const student = await person();
      const enrollment = await enter(student, one);
      await enter(student, two);
      const first = await leave(student, one);
      expect(enrollment.status).toBe('ACTIVE');
      await expect(leave(student, one)).rejects.toEqual(
        code('REQUEST_ALREADY_PENDING'),
      );
      await t.classroomRequests.approve(at.admin, first.id);
      expect(enrollment.status).toBe('REMOVED');
      expect(membershipOf(student)?.status).toBe('ACTIVE');
      await expect(leave(student, one)).rejects.toEqual(code('NOT_FOUND'));

      const second = await leave(student, two);
      await t.classroomRequests.approve(at.admin, second.id);
      expect(statusOf(second.id)).toBe('APPROVED');
      expect(membershipOf(student)?.status).toBe('REMOVED');
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'membership.ended',
        metadata: { reason: 'LAST_CLASSROOM_LEFT' },
      });

      // Coming back uses the same enrollment, so its progress continues.
      t.clock.advance(1000);
      await enter(student, one);
      expect(t.rooms.enrollments).toHaveLength(2);
      expect(enrollment).toMatchObject({ status: 'ACTIVE', endedAt: null });
      expect(membershipOf(student)?.status).toBe('ACTIVE');
    });

    it('is for students of that classroom, and not while suspended', async () => {
      const at = await school();
      const room = await classroom(at);
      const student = await person();
      await enter(student, room);
      const stranger = await person();
      await expect(leave(stranger, room)).rejects.toEqual(code('NOT_FOUND'));
      await expect(leave(student, { id: randomUUID() })).rejects.toEqual(
        code('NOT_FOUND'),
      );
      await setInstitution(at.id, InstitutionStatus.Suspended);
      await expect(leave(student, room)).rejects.toEqual(
        code('INSTITUTION_SUSPENDED'),
      );
      await setInstitution(at.id, InstitutionStatus.Deleted);
      await expect(leave(student, room)).rejects.toEqual(code('NOT_FOUND'));
    });

    it('removing a student cancels the request to leave', async () => {
      const at = await school();
      const room = await classroom(at);
      const student = await person();
      const enrollment = await enter(student, room);
      const request = await leave(student, room);
      const remove = () =>
        t.classrooms.removeStudent(at.admin, room.id, enrollment.id);
      await remove();
      expect(statusOf(request.id)).toBe('CANCELLED');
      expect(membershipOf(student)?.status).toBe('REMOVED');
      await expect(remove()).rejects.toEqual(code('NOT_FOUND'));
    });

    it('a pending request without an enrollment changes nothing', async () => {
      const at = await school();
      const room = await classroom(at);
      const student = await person();
      const enrollment = await enter(student, room);
      const request = await leave(student, room);
      // Cannot happen through the API.
      enrollment.status = 'REMOVED' as never;
      await expect(
        t.classroomRequests.approve(at.admin, request.id),
      ).rejects.toEqual(code('REQUEST_ALREADY_RESOLVED'));
    });
  });

  it('deleting an account leaves its classrooms and cancels every request', async () => {
    const [at, elsewhere] = [await school(), await school()];
    const student = await person();
    const enrollment = await enter(student, await classroom(at));
    const toLeave = await leave(student, { id: enrollment.classroomId });
    const toJoin = await join(student, await classroom(elsewhere));
    await t.accounts.deleteOwn(student.id, PASSWORD);
    expect(enrollment.status).toBe('REMOVED');
    expect([statusOf(toLeave.id), statusOf(toJoin.id)]).toEqual([
      'CANCELLED',
      'CANCELLED',
    ]);
    const newcomer = await person();
    const request = await join(newcomer, await classroom(at));
    await t.accounts.deleteOwn(newcomer.id, PASSWORD);
    expect(statusOf(request.id)).toBe('CANCELLED');
  });

  it('reads pages', async () => {
    const empty = { items: [], total: 0, ...PAGE };
    const id = randomUUID();
    expect(await t.classrooms.listStudents(id, undefined, PAGE)).toEqual(empty);
    expect(await t.classroomRequests.listMine(id, PAGE)).toEqual(empty);
    expect(
      await t.classroomRequests.listOfClassroom(id, undefined, PAGE),
    ).toEqual(empty);
    expect(await t.classrooms.listMine(id)).toEqual([]);
    await expect(t.classrooms.get(id)).rejects.toEqual(code('NOT_FOUND'));
  });
});
