import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ClassroomsController } from '../../src/modules/classrooms/presentation/classrooms.controller.js';
import { type AuthApp, startAuthApp } from '../support/auth-app.js';

const PASSWORD = 'first-password';

type Json = Record<string, unknown>;
interface Person {
  id: string;
  email: string;
  userCode: string;
  bearer: string | undefined;
}
interface School {
  id: string;
  admin: Person;
}
interface Room {
  id: string;
  code: string;
}
interface Page {
  items: Json[];
  total: number;
}

async function register(t: AuthApp, changes: Json = {}): Promise<Person> {
  const email = `${randomUUID()}@example.com`;
  const reply = await t.post('/auth/register', {
    body: {
      firstName: 'Ana',
      lastName: 'Pérez',
      email,
      password: PASSWORD,
      birthDate: '1990-05-20',
      acceptTerms: true,
      ...changes,
    },
  });
  expect(reply.status).toBe(201);
  const user = reply.body.user as unknown as Person;
  return { ...user, bearer: reply.body.accessToken };
}

async function administrator(t: AuthApp): Promise<Person> {
  const root = await register(t);
  await t.query(`UPDATE users SET platform_role = 'ADMIN' WHERE id = $1`, [
    root.id,
  ]);
  return root;
}

describe('classrooms and requests (e2e)', { timeout: 30_000 }, () => {
  let t: AuthApp;
  let root: Person;

  const person = (changes?: Json) => register(t, changes);
  const school = async (name = 'Colegio Sol'): Promise<School> => {
    const admin = await person();
    const reply = await t.post('/admin/institutions', {
      bearer: root.bearer,
      body: {
        name,
        contactEmail: 'info@school.edu',
        adminEmail: admin.email,
        adminName: 'Rectoría',
      },
    });
    expect(reply.status).toBe(201);
    return { id: (reply.body.institution as School).id, admin };
  };
  const teacher = async (at: School, changes?: Json) => {
    const who = await person(changes);
    const reply = await t.post(`/institutions/${at.id}/teachers`, {
      bearer: at.admin.bearer,
      body: { userCode: who.userCode },
    });
    expect(reply.status).toBe(201);
    return { ...who, membershipId: String(reply.body.membershipId) };
  };
  const createRoom = (at: School, who: Person, body: Json = { name: '5A' }) =>
    t.post(`/institutions/${at.id}/classrooms`, { bearer: who.bearer, body });
  const room = async (at: School, who = at.admin, name = '5A') => {
    const reply = await createRoom(at, who, { name });
    expect(reply.status).toBe(201);
    return reply.body as unknown as Room;
  };
  const ask = (who: Person, body: Json) =>
    t.post('/classroom-requests', { bearer: who.bearer, body });
  const join = (who: Person, at: Room, message?: string) =>
    ask(who, { type: 'JOIN', classroomCode: at.code, message });
  const leave = (who: Person, at: Room) =>
    ask(who, { type: 'LEAVE', classroomId: at.id });
  const answer = (who: Person, id: unknown, verb = 'approve') =>
    t.post(`/classroom-requests/${String(id)}/${verb}`, { bearer: who.bearer });
  const enter = async (who: Person, at: Room) => {
    const { body } = await join(who, at);
    expect((await answer(root, body.id)).status).toBe(200);
  };
  const page = async (who: Person, path: string) => {
    const reply = await t.get(path, { bearer: who.bearer });
    expect(reply.status).toBe(200);
    return reply.body as unknown as Page;
  };
  const students = (who: Person, at: Room, query = '') =>
    page(who, `/classrooms/${at.id}/students?${query}`);
  const requests = (who: Person, at: Room, query = '') =>
    page(who, `/classrooms/${at.id}/requests?${query}`);
  const setTeachers = (who: Person, at: Room, membershipIds: unknown) =>
    t.put(`/classrooms/${at.id}/teachers`, {
      bearer: who.bearer,
      body: { membershipIds },
    });
  const archive = (who: Person, at: Room) =>
    t.post(`/classrooms/${at.id}/archive`, { bearer: who.bearer });
  const mine = async (who: Person) =>
    (await t.get('/classrooms/me', { bearer: who.bearer }))
      .body as unknown as Json[];
  const memberships = async (who: Person) =>
    (await t.get('/auth/me', { bearer: who.bearer })).body.memberships as {
      role: string;
    }[];
  const setStatus = (at: School, status: string) =>
    t.patch(`/admin/institutions/${at.id}/status`, {
      bearer: root.bearer,
      body: { status },
    });
  const block = (who: Person, status: string) =>
    t.patch(`/admin/users/${who.id}/status`, {
      bearer: root.bearer,
      body: { status },
    });
  const outcome = (reply: { status: number; body: { code?: string } }) =>
    `${reply.status} ${reply.body.code ?? ''}`.trim();

  /** Every route of a classroom, with a valid body. Harmless ones first. */
  const routes = (id: string, enrollmentId: string = randomUUID()) =>
    [
      ['get', `/classrooms/${id}`],
      ['get', `/classrooms/${id}/requests`],
      ['get', `/classrooms/${id}/students`],
      ['patch', `/classrooms/${id}`, { name: 'Otra' }],
      ['put', `/classrooms/${id}/teachers`, { membershipIds: [] }],
      ['delete', `/classrooms/${id}/students/${enrollmentId}`],
      ['post', `/classrooms/${id}/archive`],
    ] as [
      method: 'get' | 'post' | 'put' | 'patch' | 'delete',
      path: string,
      body?: unknown,
    ][];
  const answers = async (
    who: Person | undefined,
    id: string,
    enrollmentId?: string,
  ) => {
    const found = new Set<string>();
    for (const [method, path, body] of routes(id, enrollmentId)) {
      found.add(outcome(await t[method](path, { bearer: who?.bearer, body })));
    }
    return [...found];
  };

  beforeAll(async () => {
    t = await startAuthApp();
    root = await administrator(t);
  }, 30_000);
  afterAll(async () => {
    await t.stop();
  });

  describe('managing', () => {
    it('creates, lists, edits and archives', async () => {
      const at = await school();
      const one = await teacher(at, { firstName: 'Zoe' });
      const created = await createRoom(at, one, {
        name: ' 5A ',
        description: ' ',
      });
      expect(created.status).toBe(201);
      expect(created.body).toEqual({
        id: created.body.id,
        institutionId: at.id,
        code: expect.stringMatching(/^CLS-/) as string,
        name: '5A',
        description: null,
        status: 'ACTIVE',
        teachers: [
          {
            membershipId: one.membershipId,
            userCode: one.userCode,
            firstName: 'Zoe',
            lastName: 'Pérez',
          },
        ],
        studentCount: 0,
        pendingRequestCount: 0,
        createdAt: expect.stringMatching(/Z$/) as string,
      });
      const own = created.body as unknown as Room;
      const other = await room(at, at.admin, '6_B%');
      const ids = async (who: Person, query = '') =>
        (
          await page(who, `/institutions/${at.id}/classrooms?${query}`)
        ).items.map((item) => item.id);
      expect(await ids(one)).toEqual([own.id]);
      expect(await ids(at.admin)).toEqual([other.id, own.id]);
      expect(await ids(root, `search=${own.code.toLowerCase()}`)).toEqual([
        own.id,
      ]);
      expect(
        await ids(at.admin, `search=${encodeURIComponent('_b%')}`),
      ).toEqual([other.id]);

      const edited = await t.patch(`/classrooms/${own.id}`, {
        bearer: one.bearer,
        body: { description: 'Jornada tarde' },
      });
      expect(edited.body).toMatchObject({
        name: '5A',
        description: 'Jornada tarde',
      });
      expect((await archive(one, own)).status).toBe(204);
      expect((await archive(one, own)).status).toBe(204);
      expect(await ids(at.admin, 'status=ARCHIVED')).toEqual([own.id]);
      const late = await t.patch(`/classrooms/${own.id}`, {
        bearer: one.bearer,
        body: { name: 'X' },
      });
      expect(outcome(late)).toBe('409 CLASSROOM_ARCHIVED');
      expect(await mine(one)).toEqual([]);
    });

    it.each([
      [{ name: ' ' }, 'name'],
      [{ name: 'x'.repeat(121) }, 'name'],
      [{ name: 'A', description: 'x'.repeat(1001) }, 'description'],
      [{ name: 'A', code: 'CLS-AAAAAA' }, 'code'],
    ])('rejects %j', async (body, field) => {
      const reply = await createRoom(await school(), root, body);
      expect(reply.body).toMatchObject({ details: [{ field }] });
    });

    it('only the institution changes the teachers, and only among its own', async () => {
      const [at, elsewhere] = [await school(), await school()];
      const [one, two] = [await teacher(at), await teacher(at)];
      const foreign = await teacher(elsewhere);
      const own = await room(at, one);
      expect(outcome(await setTeachers(one, own, []))).toBe('403 FORBIDDEN');
      for (const ids of [
        [foreign.membershipId],
        [one.membershipId, one.membershipId],
        ['x'],
        'x',
      ]) {
        expect((await setTeachers(at.admin, own, ids)).body).toMatchObject({
          details: [{ field: 'membershipIds' }],
        });
      }
      const both = [one.membershipId, two.membershipId];
      const reply = await setTeachers(at.admin, own, both);
      expect(reply.body.teachers).toHaveLength(2);
      expect((await students(two, own)).total).toBe(0);
    });
  });

  describe('isolation', () => {
    it('a new route of a classroom must be added to these tests', () => {
      const handlers = Object.getOwnPropertyNames(
        ClassroomsController.prototype,
      ).filter((name) => name !== 'constructor');
      expect(handlers).toHaveLength(routes('x').length);
    });

    it('answers each kind of person the same on every route', async () => {
      const [at, elsewhere] = [await school(), await school()];
      const [one, neighbour] = [await teacher(at), await teacher(at)];
      const foreign = await teacher(elsewhere);
      const own = await room(at, one);
      const other = await room(at, neighbour);
      const [student, classmate, outsider, waiting] = [
        await person(),
        await person(),
        await person(),
        await person(),
      ];
      await enter(student, own);
      await enter(classmate, other);
      await join(waiting, own);
      const [enrolled] = (await students(one, own)).items;
      const enrollmentId = String(enrolled?.enrollmentId);

      for (const [who, expected] of [
        [undefined, '401 UNAUTHORIZED'],
        [student, '403 FORBIDDEN'],
        // Same institution, another classroom.
        [neighbour, '404 NOT_FOUND'],
        [classmate, '404 NOT_FOUND'],
        // Another institution.
        [elsewhere.admin, '404 NOT_FOUND'],
        [foreign, '404 NOT_FOUND'],
        // Nobody there yet.
        [waiting, '404 NOT_FOUND'],
        [outsider, '404 NOT_FOUND'],
      ] as const) {
        expect(await answers(who, own.id, enrollmentId)).toEqual([expected]);
      }
      const hidden = await t.get(`/classrooms/${own.id}`, {
        bearer: foreign.bearer,
      });
      const missing = await t.get(`/classrooms/${randomUUID()}`, {
        bearer: foreign.bearer,
      });
      expect(hidden.body.message).toBe(missing.body.message);
      expect(await answers(one, 'not-a-uuid')).toEqual(['400 BAD_REQUEST']);
      // Nothing changed.
      expect((await students(one, own)).total).toBe(1);
      for (const who of [outsider, student]) {
        const reply = await createRoom(at, who);
        expect(reply.status).toBe(who === student ? 403 : 404);
      }
    });

    it('a request is answered only from its own classroom', async () => {
      const [at, elsewhere] = [await school(), await school()];
      const [one, neighbour] = [await teacher(at), await teacher(at)];
      const own = await room(at, one);
      await room(at, neighbour);
      const who = await person();
      const { body } = await join(who, own);
      const missing = await answer(neighbour, randomUUID());
      for (const actor of [neighbour, elsewhere.admin, who]) {
        for (const verb of ['approve', 'reject']) {
          const reply = await answer(actor, body.id, verb);
          expect(outcome(reply)).toBe('404 NOT_FOUND');
          expect(reply.body.message).toBe(missing.body.message);
        }
      }
      const cancel = await t.delete(`/classroom-requests/${String(body.id)}`, {
        bearer: one.bearer,
      });
      expect(outcome(cancel)).toBe('404 NOT_FOUND');
      expect((await answer(one, body.id)).body.status).toBe('APPROVED');
    });

    it("a student of another classroom cannot be removed through one's own", async () => {
      const at = await school();
      const [one, neighbour] = [await teacher(at), await teacher(at)];
      const own = await room(at, one);
      const other = await room(at, neighbour);
      await enter(await person(), other);
      const [enrolled] = (await students(neighbour, other)).items;
      const reply = await t.delete(
        `/classrooms/${own.id}/students/${String(enrolled?.enrollmentId)}`,
        { bearer: one.bearer },
      );
      expect(reply.status).toBe(404);
      expect((await students(neighbour, other)).total).toBe(1);
    });

    it('losing the classroom or the institution cuts the access at once', async () => {
      const at = await school();
      const one = await teacher(at);
      const [first, second] = [await room(at, one), await room(at, one)];
      const student = await person();
      await enter(student, first);
      const { body } = await join(await person(), first);
      expect((await students(one, first)).total).toBe(1);

      await setTeachers(at.admin, first, []);
      expect(await answers(one, first.id)).toEqual(['404 NOT_FOUND']);
      expect(outcome(await answer(one, body.id))).toBe('404 NOT_FOUND');
      expect((await students(one, second)).total).toBe(0);

      await t.delete(`/institutions/${at.id}/teachers/${one.membershipId}`, {
        bearer: at.admin.bearer,
      });
      expect(await answers(one, second.id)).toEqual(['404 NOT_FOUND']);
      expect(await mine(one)).toEqual([]);
      // The classroom and its students go on without the teacher.
      const left = await t.get(`/classrooms/${first.id}`, {
        bearer: at.admin.bearer,
      });
      expect(left.body).toMatchObject({ teachers: [], studentCount: 1 });
    });

    it('suspending the institution blocks its classrooms, not the others', async () => {
      const [at, elsewhere] = [await school(), await school()];
      const one = await teacher(at);
      const own = await room(at, one);
      const other = await room(elsewhere);
      const student = await person();
      await enter(student, own);
      await enter(student, other);
      await setStatus(at, 'SUSPENDED');
      for (const who of [at.admin, one, student]) {
        expect(await answers(who, own.id)).toEqual([
          '403 INSTITUTION_SUSPENDED',
        ]);
      }
      expect(outcome(await leave(student, own))).toBe(
        '403 INSTITUTION_SUSPENDED',
      );
      expect(outcome(await join(await person(), own))).toBe(
        '404 CLASSROOM_CODE_NOT_FOUND',
      );
      expect((await mine(student)).map((item) => item.id)).toEqual([other.id]);
      await setStatus(at, 'ACTIVE');
      expect(await mine(student)).toHaveLength(2);
    });
  });

  describe('joining', () => {
    it('waits, and approving gives the classroom and the institution', async () => {
      const at = await school('Colegio Luna');
      const one = await teacher(at, { firstName: 'Zoe' });
      const own = await room(at, one);
      const who = await person({
        firstName: 'Max',
        birthDate: '2013-05-20',
        guardianDeclaration: true,
      });
      const reply = await ask(who, {
        type: 'JOIN',
        classroomCode: ` ${own.code.toLowerCase()} `,
        message: ' Soy Max ',
      });
      expect(reply.status).toBe(201);
      expect(reply.body).toEqual({
        id: reply.body.id,
        type: 'JOIN',
        status: 'PENDING',
        message: 'Soy Max',
        createdAt: expect.stringMatching(/Z$/) as string,
        resolvedAt: null,
        classroom: { id: own.id, name: '5A' },
        institution: { id: at.id, name: 'Colegio Luna' },
      });
      expect([await mine(who), await memberships(who)]).toEqual([[], []]);

      const inbox = await t.get(
        `/classrooms/${own.id}/requests?status=PENDING`,
        { bearer: one.bearer },
      );
      expect(inbox.body).toMatchObject({ total: 1 });
      expect((inbox.body as unknown as Page).items[0]).toEqual({
        id: reply.body.id,
        type: 'JOIN',
        status: 'PENDING',
        message: 'Soy Max',
        createdAt: reply.body.createdAt,
        resolvedAt: null,
        person: {
          userCode: who.userCode,
          firstName: 'Max',
          lastName: 'Pérez',
        },
      });
      const approved = await answer(one, reply.body.id);
      expect(approved.body).toMatchObject({
        status: 'APPROVED',
        resolvedAt: expect.stringMatching(/Z$/) as string,
      });
      const list = await t.get(`/classrooms/${own.id}/students`, {
        bearer: one.bearer,
      });
      for (const { text } of [inbox, approved, list]) {
        expect(text).not.toContain(who.email);
        expect(text).not.toMatch(/email|phone|birth/i);
      }
      expect(await memberships(who)).toMatchObject([{ role: 'STUDENT' }]);
      expect(await mine(who)).toEqual([
        {
          id: own.id,
          name: '5A',
          description: null,
          role: 'STUDENT',
          code: null,
          institution: { id: at.id, name: 'Colegio Luna' },
          teachers: [{ firstName: 'Zoe', lastName: 'Pérez' }],
          leaveRequested: false,
        },
      ]);
      expect(await mine(one)).toMatchObject([
        { role: 'TEACHER', code: own.code },
      ]);
      expect(outcome(await answer(one, reply.body.id, 'reject'))).toBe(
        '409 REQUEST_ALREADY_RESOLVED',
      );
      expect(outcome(await join(who, own))).toBe('409 ALREADY_ENROLLED');
      expect(outcome(await archive(one, own))).toBe(
        '409 CLASSROOM_HAS_STUDENTS',
      );
    });

    it('rejects who already teaches or manages there, not elsewhere', async () => {
      const [at, elsewhere] = [await school(), await school()];
      const one = await teacher(at);
      const own = await room(at);
      for (const who of [one, at.admin]) {
        expect(outcome(await join(who, own))).toBe('409 STAFF_CANNOT_JOIN');
      }
      expect((await join(one, await room(elsewhere))).status).toBe(201);
    });

    it('answers the same for unknown, archived and deleted, and checks the body', async () => {
      const [at, gone] = [await school(), await school()];
      const [archived, hidden] = [await room(at), await room(gone)];
      await archive(at.admin, archived);
      await t.delete(`/admin/institutions/${gone.id}`, { bearer: root.bearer });
      const who = await person();
      const messages = new Set<unknown>();
      for (const code of ['CLS-222222', archived.code, hidden.code]) {
        const reply = await ask(who, { type: 'JOIN', classroomCode: code });
        expect(outcome(reply)).toBe('404 CLASSROOM_CODE_NOT_FOUND');
        messages.add(reply.body.message);
      }
      expect(messages.size).toBe(1);
      for (const [body, field] of [
        [{ type: 'JOIN' }, 'classroomCode'],
        [{ type: 'JOIN', classroomCode: 'KIN-222222' }, 'classroomCode'],
        [{ type: 'LEAVE', classroomCode: 'CLS-222222' }, 'classroomId'],
        [{ type: 'OTHER' }, 'type'],
        [
          {
            type: 'JOIN',
            classroomCode: 'CLS-222222',
            message: 'x'.repeat(301),
          },
          'message',
        ],
      ] as const) {
        expect((await ask(who, body)).body).toMatchObject({
          details: [{ field }],
        });
      }
    });

    it('can be sent again after being rejected or cancelled, and archiving cancels it', async () => {
      const at = await school();
      const own = await room(at);
      const who = await person();
      const first = (await join(who, own)).body.id;
      expect(outcome(await join(who, own))).toBe('409 REQUEST_ALREADY_PENDING');
      await answer(at.admin, first, 'reject');
      const second = (await join(who, own)).body.id;
      const cancel = () =>
        t.delete(`/classroom-requests/${String(second)}`, {
          bearer: who.bearer,
        });
      expect((await cancel()).status).toBe(204);
      expect(outcome(await cancel())).toBe('409 REQUEST_ALREADY_RESOLVED');
      expect((await join(who, own)).status).toBe(201);
      await archive(at.admin, own);
      const history = await page(who, '/classroom-requests/me');
      expect(history.items.map((item) => item.status)).toEqual([
        'CANCELLED',
        'CANCELLED',
        'REJECTED',
      ]);
      expect((await requests(at.admin, own, 'status=CANCELLED')).total).toBe(2);
      const oldest = await requests(at.admin, own, 'page=1&pageSize=1');
      expect(oldest).toMatchObject({ total: 3, items: [{ id: first }] });
    });

    it('does not let in blocked or deleted accounts', async () => {
      const at = await school();
      const own = await room(at);
      for (const status of ['SUSPENDED', 'BANNED']) {
        const who = await person();
        const { body } = await join(who, own);
        await block(who, status);
        expect(outcome(await answer(at.admin, body.id))).toBe(
          '409 ACCOUNT_NOT_ACTIVE',
        );
        await block(who, 'ACTIVE');
        expect((await answer(at.admin, body.id)).status).toBe(200);
      }
      const gone = await person();
      const { body } = await join(gone, own);
      await t.delete('/users/me', {
        bearer: gone.bearer,
        body: { password: PASSWORD },
      });
      expect(outcome(await answer(at.admin, body.id))).toBe(
        '409 REQUEST_ALREADY_RESOLVED',
      );
      expect((await students(at.admin, own)).total).toBe(2);
    });
  });

  describe('leaving', () => {
    it('one of two keeps the membership; the last one ends it; coming back continues', async () => {
      const at = await school();
      const one = await teacher(at);
      const [first, second] = [await room(at, one), await room(at, one)];
      const who = await person();
      await enter(who, first);
      await enter(who, second);
      const before = (await students(one, first)).items[0];
      const { body } = await leave(who, first);
      expect(
        (await mine(who)).map((item) => item.leaveRequested).sort(),
      ).toEqual([false, true]);
      expect(outcome(await answer(who, body.id))).toBe('403 FORBIDDEN');
      await answer(one, body.id);
      expect(await mine(who)).toHaveLength(1);
      expect(await memberships(who)).toHaveLength(1);
      expect(outcome(await leave(who, first))).toBe('404 NOT_FOUND');

      const last = await leave(who, second);
      await answer(at.admin, last.body.id);
      expect([await mine(who), await memberships(who)]).toEqual([[], []]);
      expect((await t.get('/auth/me', { bearer: who.bearer })).status).toBe(
        200,
      );

      await enter(who, first);
      const after = (await students(one, first)).items[0];
      expect(after).toMatchObject({
        enrollmentId: before?.enrollmentId,
        membershipId: before?.membershipId,
      });
      expect(after?.enrolledAt).not.toBe(before?.enrolledAt);
    });

    it('removing a student cancels the request to leave and is audited', async () => {
      const at = await school();
      const one = await teacher(at);
      const own = await room(at, one);
      const who = await person();
      await enter(who, own);
      const { body } = await leave(who, own);
      const [enrolled] = (await students(one, own)).items;
      const remove = () =>
        t.delete(
          `/classrooms/${own.id}/students/${String(enrolled?.enrollmentId)}`,
          { bearer: one.bearer },
        );
      expect((await remove()).status).toBe(204);
      expect((await remove()).status).toBe(404);
      const history = await page(who, '/classroom-requests/me');
      expect(history.items[0]).toMatchObject({
        id: body.id,
        status: 'CANCELLED',
      });
      const audit = await t.query<{ action: string; actor: string }>(
        `SELECT action, actor_user_id AS actor FROM audit_logs
         WHERE institution_id = $1 AND metadata->>'userId' = $2`,
        [at.id, who.id],
      );
      expect(audit.map(({ action }) => action).sort()).toEqual([
        'enrollment.ended',
        'enrollment.started',
        'membership.ended',
        'membership.started',
        'request.approved',
      ]);
      expect(
        audit.find(({ action }) => action === 'enrollment.ended')?.actor,
      ).toBe(one.id);
    });
  });

  it('lists students by name, with search and pages', async () => {
    const at = await school();
    const own = await room(at);
    for (const firstName of ['Zoe', 'Ana', 'Max']) {
      await enter(await person({ firstName }), own);
    }
    const names = async (query: string) =>
      (await students(at.admin, own, query)).items.map(
        (item) => item.firstName,
      );
    expect(await names('')).toEqual(['Ana', 'Max', 'Zoe']);
    expect(await names('page=2&pageSize=2')).toEqual(['Zoe']);
    expect(await names('search=max p')).toEqual(['Max']);
    expect(await names('search=example.com')).toEqual([]);
  });

  describe('simultaneous requests', () => {
    const rounds = async (work: () => Promise<void>) => {
      for (let round = 0; round < 4; round++) await work();
    };

    it('approving twice enrolls once', async () => {
      const at = await school();
      const one = await teacher(at);
      await rounds(async () => {
        const own = await room(at, one);
        const { body } = await join(await person(), own);
        const replies = await Promise.all([
          answer(one, body.id),
          answer(at.admin, body.id),
          answer(root, body.id, 'reject'),
        ]);
        expect(replies.map((reply) => reply.status).sort()).toEqual([
          200, 409, 409,
        ]);
        const approved = replies
          .slice(0, 2)
          .some(({ status }) => status === 200);
        expect((await students(one, own)).total).toBe(approved ? 1 : 0);
      });
    });

    it('sending the same request twice leaves one', async () => {
      const own = await room(await school());
      await rounds(async () => {
        const who = await person();
        const replies = await Promise.all([join(who, own), join(who, own)]);
        expect(replies.map(outcome).sort()).toEqual([
          '201',
          '409 REQUEST_ALREADY_PENDING',
        ]);
      });
    });

    it('archiving while approving or joining never leaves anyone inside', async () => {
      const at = await school();
      await rounds(async () => {
        const own = await room(at);
        const { body } = await join(await person(), own);
        await Promise.all([
          answer(at.admin, body.id),
          archive(at.admin, own),
          join(await person(), own),
        ]);
        const { body: after } = await t.get(`/classrooms/${own.id}`, {
          bearer: at.admin.bearer,
        });
        if (after.status === 'ARCHIVED') {
          expect(after).toMatchObject({
            studentCount: 0,
            pendingRequestCount: 0,
          });
        } else {
          expect(after.studentCount).toBe(1);
        }
      });
    });

    it('leaving the last two classrooms at once ends the membership', async () => {
      const at = await school();
      await rounds(async () => {
        const [first, second] = [await room(at), await room(at)];
        const who = await person();
        await enter(who, first);
        await enter(who, second);
        const asked = [await leave(who, first), await leave(who, second)];
        const replies = await Promise.all(
          asked.map(({ body }) => answer(at.admin, body.id)),
        );
        expect(replies.map((reply) => reply.status)).toEqual([200, 200]);
        expect(await memberships(who)).toEqual([]);
      });
    });

    it('deleting the account while it is approved, or appointed, leaves nothing active', async () => {
      const at = await school();
      await rounds(async () => {
        const own = await room(at);
        const who = await person();
        const { body } = await join(who, own);
        const [removed] = await Promise.all([
          t.delete('/users/me', {
            bearer: who.bearer,
            body: { password: PASSWORD },
          }),
          answer(at.admin, body.id),
        ]);
        expect(removed.status).toBe(204);
        expect((await students(at.admin, own)).total).toBe(0);
        expect((await requests(at.admin, own, 'status=PENDING')).total).toBe(0);

        const other = await person();
        const asked = await join(other, own);
        const replies = await Promise.all([
          t.post(`/institutions/${at.id}/teachers`, {
            bearer: at.admin.bearer,
            body: { userCode: other.userCode },
          }),
          answer(at.admin, asked.body.id),
        ]);
        // One role per institution, whoever wins.
        expect(replies.filter(({ status }) => status < 300)).toHaveLength(1);
        expect(await memberships(other)).toHaveLength(1);
      });
    });

    it('a teacher removed while creating a classroom does not keep it', async () => {
      const at = await school();
      await rounds(async () => {
        const one = await teacher(at);
        const [created] = await Promise.all([
          createRoom(at, one),
          t.delete(`/institutions/${at.id}/teachers/${one.membershipId}`, {
            bearer: at.admin.bearer,
          }),
        ]);
        expect([201, 404]).toContain(created.status);
        const active = await t.query(
          `SELECT 1 FROM classroom_teachers WHERE membership_id = $1 AND removed_at IS NULL`,
          [one.membershipId],
        );
        expect(active).toEqual([]);
      });
    });
  });
});

describe('classroom codes: attempts (e2e)', { timeout: 30_000 }, () => {
  let t: AuthApp;
  beforeAll(async () => {
    t = await startAuthApp({ rateLimit: true });
  }, 30_000);
  afterAll(async () => {
    await t.stop();
  });

  it('allows 5 per minute to each person, also from the same address', async () => {
    const [guesser, classmate] = [await register(t), await register(t)];
    const attempt = (who: Person) =>
      t.post('/classroom-requests', {
        bearer: who.bearer,
        body: { type: 'JOIN', classroomCode: 'CLS-222222' },
      });
    for (let i = 0; i < 5; i++) {
      expect((await attempt(guesser)).status).toBe(404);
    }
    const blocked = await attempt(guesser);
    expect([blocked.status, blocked.body.code]).toEqual([
      429,
      'TOO_MANY_REQUESTS',
    ]);
    // The rest of the school shares the address, not the limit.
    expect((await attempt(classmate)).status).toBe(404);
    const own = await t.get('/classroom-requests/me', {
      bearer: guesser.bearer,
    });
    expect(own.status).toBe(200);
  });
});
