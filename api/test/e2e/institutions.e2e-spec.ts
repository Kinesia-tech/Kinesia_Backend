import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InstitutionsController } from '../../src/modules/institutions/presentation/institutions.controller.js';
import { REQUIRED_INSTITUTION_ROLES } from '../../src/shared/presentation/access.decorators.js';
import { type AuthApp, startAuthApp, tokenOf } from '../support/auth-app.js';
import { IMAGES } from '../support/images.js';

const PASSWORD = 'first-password';
const PNG = IMAGES['image/png'];

type Json = Record<string, unknown>;
interface Person {
  id: string;
  email: string;
  userCode: string;
  bearer: string | undefined;
}
interface School {
  id: string;
  code: string;
  admin: Person;
}

describe('institutions and memberships (e2e)', { timeout: 30_000 }, () => {
  let t: AuthApp;
  let root: Person;

  const login = async (email: string): Promise<Person> => {
    const reply = await t.post('/auth/login', {
      body: { email, password: PASSWORD },
    });
    expect(reply.status).toBe(200);
    const user = reply.body.user as unknown as Person;
    return { ...user, bearer: reply.body.accessToken };
  };
  const person = async (changes: Json = {}): Promise<Person> => {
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
  };
  const create = (body: Json = {}) =>
    t.post('/admin/institutions', {
      bearer: root.bearer,
      body: {
        name: 'Colegio Sol',
        contactEmail: 'info@school.edu',
        adminEmail: `${randomUUID()}@school.edu`,
        adminName: 'Rectoría',
        ...body,
      },
    });
  /** An institution whose account is already activated. */
  const school = async (name = 'Colegio Sol'): Promise<School> => {
    const adminEmail = `${randomUUID()}@school.edu`;
    const reply = await create({ name, adminEmail });
    expect(reply.status).toBe(201);
    const activation = await t.post('/auth/activate', {
      body: {
        token: tokenOf(String(reply.body.activationUrl)),
        newPassword: PASSWORD,
        acceptTerms: true,
      },
    });
    expect(activation.status).toBe(204);
    const { id, code } = reply.body.institution as School;
    return { id, code, admin: await login(adminEmail) };
  };
  const appoint = (at: School, who: Person, bearer = at.admin.bearer) =>
    t.post(`/institutions/${at.id}/teachers`, {
      bearer,
      body: { userCode: who.userCode },
    });
  /** Stage 5 will do this by approving a request. */
  const enroll = (at: School, who: Person) =>
    t.query(
      `INSERT INTO institution_memberships (institution_id, user_id, role, joined_at)
       VALUES ($1, $2, 'STUDENT', $3)`,
      // The clock of the API: that of the database may differ, and the order depends on it.
      [at.id, who.id, new Date()],
    );
  const setStatus = (at: School, status: string, reason?: string) =>
    t.patch(`/admin/institutions/${at.id}/status`, {
      bearer: root.bearer,
      body: { status, reason },
    });
  const membershipsOf = async (who: Person) =>
    (await t.get('/auth/me', { bearer: who.bearer })).body.memberships as {
      id: string;
      role: string;
      institution: Json;
    }[];
  const auditOf = (institutionId: string) =>
    t.query<{ action: string; actor_user_id: string; metadata: Json }>(
      `SELECT action, actor_user_id, metadata FROM audit_logs
       WHERE institution_id = $1 ORDER BY created_at, id`,
      [institutionId],
    );

  /** Every route of an institution, with a valid body. */
  const routes = (id: string, membershipId: string = randomUUID()) =>
    [
      ['get', `/institutions/${id}`],
      ['patch', `/institutions/${id}`, { logoKey: null }],
      [
        'post',
        `/institutions/${id}/uploads`,
        { contentType: 'image/png', sizeBytes: 10 },
      ],
      ['get', `/institutions/${id}/members`],
      ['post', `/institutions/${id}/teachers`, { userCode: 'KIN-AAAAAA' }],
      ['delete', `/institutions/${id}/teachers/${membershipId}`],
    ] as [method: 'get' | 'post' | 'patch' | 'delete', string, unknown?][];
  const answers = async (
    bearer: string | undefined,
    id: string,
    membershipId?: string,
  ) => {
    const found = new Set<string>();
    for (const [method, path, body] of routes(id, membershipId)) {
      const reply = await t[method](path, { bearer, body });
      found.add(`${reply.status} ${reply.body.code ?? ''}`.trim());
    }
    return [...found];
  };

  beforeAll(async () => {
    t = await startAuthApp();
    root = await person();
    await t.query(`UPDATE users SET platform_role = 'ADMIN' WHERE id = $1`, [
      root.id,
    ]);
  });
  afterAll(async () => {
    await t.stop();
  });

  describe('creating one', () => {
    it('gives a link once, activates the account and shows the membership', async () => {
      const adminEmail = `New-${randomUUID()}@School.edu`;
      const reply = await create({ name: ' Luna ', adminEmail });
      expect(reply.status).toBe(201);
      expect(reply.headers.get('cache-control')).toBe('no-store');
      const institution = reply.body.institution as Json;
      expect(institution).toEqual({
        id: institution.id,
        code: expect.stringMatching(/^INS-/) as string,
        name: 'Luna',
        contactEmail: 'info@school.edu',
        logoUrl: null,
        status: 'ACTIVE',
        createdAt: institution.createdAt,
      });
      const url = String(reply.body.activationUrl);
      expect(url).toMatch(/^http:\/\/localhost:5173\/activate\?token=/);
      expect(t.mail.sent.at(-1)).toMatchObject({
        to: adminEmail.toLowerCase(),
      });
      // The link itself is nowhere in the database.
      const stored = JSON.stringify([
        await auditOf(String(institution.id)),
        await t.query('SELECT * FROM password_tokens'),
      ]);
      expect(stored).not.toContain(tokenOf(url));

      await t.post('/auth/activate', {
        body: { token: tokenOf(url), newPassword: PASSWORD, acceptTerms: true },
      });
      const admin = await login(adminEmail);
      expect(await membershipsOf(admin)).toEqual([
        {
          id: expect.any(String) as string,
          role: 'INSTITUTION_ADMIN',
          institution: {
            id: institution.id,
            code: institution.code,
            name: 'Luna',
            logoUrl: null,
            status: 'ACTIVE',
          },
        },
      ]);
    });

    it('uses an existing account, which keeps its password and its space', async () => {
      const who = await person();
      const reply = await create({ adminEmail: who.email.toUpperCase() });
      expect([reply.status, reply.body.activationUrl]).toEqual([201, null]);
      expect(await membershipsOf(await login(who.email))).toHaveLength(1);
      const same = await t.query('SELECT 1 FROM users WHERE email = $1', [
        who.email,
      ]);
      expect(same).toHaveLength(1);
    });

    it('creates one account when two institutions arrive at once with the same email', async () => {
      const adminEmail = `${randomUUID()}@school.edu`;
      const replies = await Promise.all([
        create({ adminEmail }),
        create({ adminEmail }),
      ]);
      expect(replies.map((reply) => reply.status)).toEqual([201, 201]);
      expect(
        replies.filter((reply) => reply.body.activationUrl !== null),
      ).toHaveLength(1);
      const rows = await t.query(
        `SELECT 1 FROM institution_memberships m JOIN users u ON u.id = m.user_id
         WHERE u.email = $1`,
        [adminEmail],
      );
      expect(rows).toHaveLength(2);
    });

    it('saves nothing when the account is blocked', async () => {
      const who = await person();
      await t.patch(`/admin/users/${who.id}/status`, {
        bearer: root.bearer,
        body: { status: 'BANNED' },
      });
      const name = `Blocked ${randomUUID()}`;
      const reply = await create({ name, adminEmail: who.email });
      expect([reply.status, reply.body.code]).toEqual([
        409,
        'ACCOUNT_NOT_ACTIVE',
      ]);
      expect(
        await t.query('SELECT 1 FROM institutions WHERE name = $1', [name]),
      ).toEqual([]);
    });

    it.each([
      [{ name: ' ' }, 'name'],
      [{ name: 'x'.repeat(151) }, 'name'],
      [{ contactEmail: 'x' }, 'contactEmail'],
      [{ adminEmail: 'x' }, 'adminEmail'],
      [{ adminName: 'x'.repeat(81) }, 'adminName'],
      [{ status: 'ACTIVE' }, 'status'],
    ])('rejects %j', async (body, field) => {
      const reply = await create(body);
      expect(reply.status).toBe(400);
      expect(reply.body).toMatchObject({ details: [{ field }] });
    });

    it('renews the link until the account is activated', async () => {
      const reply = await create();
      const { id } = reply.body.institution as School;
      const renew = () =>
        t.post(`/admin/institutions/${id}/activation-link`, {
          bearer: root.bearer,
        });
      const activate = (url: unknown) =>
        t.post('/auth/activate', {
          body: {
            token: tokenOf(String(url)),
            newPassword: PASSWORD,
            acceptTerms: true,
          },
        });
      const next = await renew();
      expect(next.status).toBe(201);
      expect((await activate(reply.body.activationUrl)).body.code).toBe(
        'INVALID_OR_EXPIRED_LINK',
      );
      expect((await activate(next.body.activationUrl)).status).toBe(204);
      const late = await renew();
      expect([late.status, late.body.code]).toEqual([409, 'ALREADY_ACTIVATED']);
    });
  });

  describe('isolation between institutions', () => {
    it('every route declares which roles may enter', () => {
      // Without this, the guard would let any signed-in person through.
      expect(
        Reflect.getMetadata(REQUIRED_INSTITUTION_ROLES, InstitutionsController),
      ).toEqual(['INSTITUTION_ADMIN']);
      const handlers = Object.getOwnPropertyNames(
        InstitutionsController.prototype,
      ).filter((name) => name !== 'constructor');
      // A new route must also be added to `routes`.
      expect(handlers).toHaveLength(routes('x').length);
    });

    it('answers each kind of person the same on every route', async () => {
      const [one, two] = [await school('Uno'), await school('Dos')];
      const [teacher, student, outsider, former] = [
        await person(),
        await person(),
        await person(),
        await person(),
      ];
      const { body: member } = await appoint(one, teacher);
      await enroll(one, student);
      const { body: left } = await appoint(one, former);
      await t.delete(
        `/institutions/${one.id}/teachers/${String(left.membershipId)}`,
        { bearer: one.admin.bearer },
      );
      const target = String(member.membershipId);

      for (const [who, expected] of [
        [undefined, '401 UNAUTHORIZED'],
        [outsider, '404 NOT_FOUND'],
        [former, '404 NOT_FOUND'],
        [two.admin, '404 NOT_FOUND'],
        [teacher, '403 FORBIDDEN'],
        [student, '403 FORBIDDEN'],
      ] as const) {
        expect(await answers(who?.bearer, one.id, target)).toEqual([expected]);
      }
      // The same answer as for one that does not exist.
      expect(await answers(two.admin.bearer, randomUUID())).toEqual([
        '404 NOT_FOUND',
      ]);
      expect(await answers(root.bearer, randomUUID())).toEqual([
        '404 NOT_FOUND',
      ]);
      expect(await answers(two.admin.bearer, 'not-a-uuid')).toEqual([
        '400 BAD_REQUEST',
      ]);
      // Nothing changed in the first one.
      expect(await membershipsOf(teacher)).toHaveLength(1);
    });

    it('a teacher of another institution cannot be removed through your own', async () => {
      const [one, two] = [await school(), await school()];
      const teacher = await person();
      const { body } = await appoint(one, teacher);
      const reply = await t.delete(
        `/institutions/${two.id}/teachers/${String(body.membershipId)}`,
        { bearer: two.admin.bearer },
      );
      expect(reply.status).toBe(404);
      expect(await membershipsOf(teacher)).toHaveLength(1);
    });

    it('lists only its own members, without private data', async () => {
      const [one, two] = [await school(), await school()];
      const [zoe, max] = [
        await person({ firstName: 'Zoe' }),
        await person({ firstName: 'Max', lastName: 'A_b%' }),
      ];
      await appoint(one, zoe);
      await appoint(two, zoe);
      await enroll(one, max);
      const list = async (at: School, query = '') => {
        const reply = await t.get(`/institutions/${at.id}/members?${query}`, {
          bearer: at.admin.bearer,
        });
        expect(reply.status).toBe(200);
        return reply.body as unknown as { items: Json[]; total: number };
      };
      const names = async (at: School, query?: string) =>
        (await list(at, query)).items.map((item) => item.firstName);

      expect(await names(one)).toEqual(['Max', 'Rectoría', 'Zoe']);
      expect(await names(two)).toEqual(['Rectoría', 'Zoe']);
      expect(await names(one, 'role=STUDENT')).toEqual(['Max']);
      expect(await names(two, 'role=STUDENT')).toEqual([]);
      expect(await names(one, `search=${zoe.userCode.toLowerCase()}`)).toEqual([
        'Zoe',
      ]);
      expect(
        await names(one, `search=${encodeURIComponent('max a_b%')}`),
      ).toEqual(['Max']);
      expect(await names(two, `search=${max.userCode}`)).toEqual([]);
      // The email is not searched either: it would reveal it.
      expect(await names(one, `search=${zoe.email}`)).toEqual([]);
      const second = await list(one, 'page=2&pageSize=2');
      expect(second).toMatchObject({ page: 2, pageSize: 2, total: 3 });
      expect(second.items).toEqual([
        {
          membershipId: expect.any(String) as string,
          role: 'TEACHER',
          joinedAt: expect.stringMatching(/Z$/) as string,
          userCode: zoe.userCode,
          firstName: 'Zoe',
          lastName: 'Pérez',
        },
      ]);
      const past = await list(one, 'page=9');
      expect([past.items, past.total]).toEqual([[], 3]);
      const bad = await t.get(`/institutions/${one.id}/members?role=ADMIN`, {
        bearer: one.admin.bearer,
      });
      expect(bad.status).toBe(400);
    });
  });

  describe('suspending and deleting', () => {
    it('blocks one institution at once and nothing else', async () => {
      const [one, two] = [await school(), await school()];
      const [teacher, student] = [await person(), await person()];
      const { body: member } = await appoint(one, teacher);
      await appoint(two, teacher);
      await enroll(one, student);
      const reply = await setStatus(one, 'SUSPENDED', ' Mora ');
      expect([reply.status, reply.body.status]).toEqual([200, 'SUSPENDED']);

      for (const who of [one.admin, teacher, student]) {
        expect(
          await answers(who.bearer, one.id, String(member.membershipId)),
        ).toEqual(['403 INSTITUTION_SUSPENDED']);
        // The personal space keeps working.
        expect((await t.get('/auth/me', { bearer: who.bearer })).status).toBe(
          200,
        );
      }
      expect((await answers(two.admin.bearer, one.id))[0]).toBe(
        '404 NOT_FOUND',
      );
      const states = (await membershipsOf(teacher)).map(
        ({ institution }) => institution.status,
      );
      expect(states).toEqual(['SUSPENDED', 'ACTIVE']);
      const other = await t.get(`/institutions/${two.id}`, {
        bearer: two.admin.bearer,
      });
      expect(other.body).toMatchObject({ id: two.id, status: 'ACTIVE' });
      // The general administrator can still look into it.
      expect(
        (await t.get(`/institutions/${one.id}`, { bearer: root.bearer }))
          .status,
      ).toBe(200);
      expect((await auditOf(one.id)).at(-1)).toEqual({
        action: 'institution.suspended',
        actor_user_id: root.id,
        metadata: { from: 'ACTIVE', to: 'SUSPENDED', reason: 'Mora' },
      });

      await setStatus(one, 'ACTIVE');
      expect(
        (await t.get(`/institutions/${one.id}`, { bearer: one.admin.bearer }))
          .status,
      ).toBe(200);
    });

    it('deleting hides it, and reactivating gives everyone back their place', async () => {
      const one = await school();
      const teacher = await person();
      await appoint(one, teacher);
      const remove = () =>
        t.delete(`/admin/institutions/${one.id}`, { bearer: root.bearer });
      expect((await remove()).status).toBe(204);
      expect((await remove()).status).toBe(204);
      expect(await membershipsOf(teacher)).toEqual([]);
      for (const { bearer } of [one.admin, root]) {
        expect(await answers(bearer, one.id)).toEqual(['404 NOT_FOUND']);
      }
      const suspend = await setStatus(one, 'SUSPENDED');
      expect([suspend.status, suspend.body.code]).toEqual([
        409,
        'INSTITUTION_DELETED',
      ]);
      expect((await setStatus(one, 'ACTIVE')).status).toBe(200);
      expect(await membershipsOf(teacher)).toHaveLength(1);
      expect((await setStatus(one, 'DELETED')).status).toBe(400);
    });
  });

  describe('teachers', () => {
    it('one person teaches here and studies there', async () => {
      const [one, two] = [await school(), await school()];
      const who = await person();
      const sent = t.mail.sent.length;
      const reply = await t.post(`/institutions/${one.id}/teachers`, {
        bearer: one.admin.bearer,
        body: { userCode: ` ${who.userCode.toLowerCase()} ` },
      });
      expect(reply.status).toBe(201);
      expect(reply.body).toMatchObject({
        role: 'TEACHER',
        userCode: who.userCode,
      });
      expect(reply.text).not.toContain(who.email);
      expect(t.mail.sent.slice(sent)).toMatchObject([{ to: who.email }]);
      await enroll(two, who);
      expect(
        (await membershipsOf(who)).map(({ role, institution }) => [
          role,
          institution.id,
        ]),
      ).toEqual([
        ['TEACHER', one.id],
        ['STUDENT', two.id],
      ]);
      const conflict = await appoint(two, who);
      expect([conflict.status, conflict.body.code]).toEqual([
        409,
        'ACTIVE_STUDENT',
      ]);
      const again = await appoint(one, who);
      expect([again.status, again.body.code]).toEqual([409, 'ALREADY_MEMBER']);
    });

    it('removing cuts the access; coming back reuses the membership and keeps the history', async () => {
      const one = await school();
      const who = await person();
      const first = (await appoint(one, who)).body;
      const path = `/institutions/${one.id}/teachers/${String(first.membershipId)}`;
      const remove = () => t.delete(path, { bearer: one.admin.bearer });
      expect((await remove()).status).toBe(204);
      expect(await membershipsOf(who)).toEqual([]);
      expect((await remove()).status).toBe(404);
      const second = (await appoint(one, who, root.bearer)).body;
      expect(second.membershipId).toBe(first.membershipId);
      const [row] = await t.query<Json>(
        `SELECT status, ended_at, joined_at FROM institution_memberships WHERE id = $1`,
        [first.membershipId],
      );
      expect(row).toMatchObject({ status: 'ACTIVE', ended_at: null });

      const history = (await auditOf(one.id)).filter(
        ({ metadata }) => metadata.userId === who.id,
      );
      expect(history).toMatchObject([
        { action: 'membership.started', actor_user_id: one.admin.id },
        {
          action: 'membership.ended',
          metadata: { joinedAt: first.joinedAt, reason: 'TEACHER_REMOVED' },
        },
        {
          action: 'membership.started',
          actor_user_id: root.id,
          metadata: { returning: true },
        },
      ]);
    });

    it('two simultaneous requests appoint once', async () => {
      const one = await school();
      const who = await person();
      const replies = await Promise.all([appoint(one, who), appoint(one, who)]);
      expect(replies.map((reply) => reply.status).sort()).toEqual([201, 409]);
      expect(await membershipsOf(who)).toHaveLength(1);
    });

    it('answers the same for unknown and blocked people, and checks the code', async () => {
      const one = await school();
      const blocked = await person();
      await t.patch(`/admin/users/${blocked.id}/status`, {
        bearer: root.bearer,
        body: { status: 'SUSPENDED' },
      });
      const unknown = { ...blocked, userCode: 'KIN-222222' };
      for (const who of [blocked, unknown]) {
        const reply = await appoint(one, who);
        expect([reply.status, reply.body.code]).toEqual([
          404,
          'PERSON_NOT_FOUND',
        ]);
      }
      for (const userCode of ['KIN-O0I1AA', one.code, 5, undefined]) {
        const reply = await t.post(`/institutions/${one.id}/teachers`, {
          bearer: one.admin.bearer,
          body: { userCode },
        });
        expect(reply.body).toMatchObject({ details: [{ field: 'userCode' }] });
      }
    });
  });

  describe('accounts', () => {
    const removeOwn = (who: Person) =>
      t.delete('/users/me', {
        bearer: who.bearer,
        body: { password: PASSWORD },
      });

    it('the last administrator of an institution cannot be deleted by anyone', async () => {
      const one = await school();
      for (const reply of [
        await removeOwn(one.admin),
        await t.delete(`/admin/users/${one.admin.id}`, { bearer: root.bearer }),
      ]) {
        expect([reply.status, reply.body.code]).toEqual([
          409,
          'LAST_INSTITUTION_ADMIN',
        ]);
      }
      // Nothing was left half done.
      expect(await membershipsOf(one.admin)).toHaveLength(1);
      await t.delete(`/admin/institutions/${one.id}`, { bearer: root.bearer });
      expect((await removeOwn(one.admin)).status).toBe(204);
    });

    it('two administrators who leave at once never leave it empty', async () => {
      for (let round = 0; round < 5; round++) {
        const one = await school();
        const other = await person();
        await appoint(one, other);
        await t.query(
          `UPDATE institution_memberships SET role = 'INSTITUTION_ADMIN' WHERE user_id = $1`,
          [other.id],
        );
        const replies = await Promise.all([
          removeOwn(one.admin),
          removeOwn(other),
        ]);
        expect(replies.map((reply) => reply.status).sort()).toEqual([204, 409]);
      }
    });

    it('deleting an account while it is appointed never leaves an active membership', async () => {
      for (let round = 0; round < 5; round++) {
        const one = await school();
        const who = await person();
        const [appointed, removed] = await Promise.all([
          appoint(one, who),
          removeOwn(who),
        ]);
        expect([201, 404]).toContain(appointed.status);
        expect(removed.status).toBe(204);
        expect(
          await t.query(
            `SELECT 1 FROM institution_memberships WHERE user_id = $1 AND status = 'ACTIVE'`,
            [who.id],
          ),
        ).toEqual([]);
      }
    });

    it('GET /admin/users filters by the role in an institution', async () => {
      const tag = randomUUID().slice(0, 8);
      const [one, two] = [await school(), await school()];
      const [teacher, student] = [
        await person({ lastName: tag }),
        await person({ lastName: tag }),
      ];
      await appoint(one, teacher);
      await appoint(two, teacher);
      await enroll(one, student);
      const ids = async (role: string) => {
        const reply = await t.get(`/admin/users?search=${tag}&role=${role}`, {
          bearer: root.bearer,
        });
        const page = reply.body as unknown as { items: Json[]; total: number };
        expect(page.total).toBe(page.items.length);
        return page.items.map((item) => item.id);
      };
      // Once, although the person teaches in two institutions.
      expect(await ids('TEACHER')).toEqual([teacher.id]);
      expect(await ids('STUDENT')).toEqual([student.id]);
      expect(await ids('INSTITUTION_ADMIN')).toEqual([]);
      expect(await ids('USER')).toEqual([student.id, teacher.id]);
      await t.delete(`/admin/institutions/${one.id}`, { bearer: root.bearer });
      expect(await ids('STUDENT')).toEqual([]);
      expect(await ids('TEACHER')).toEqual([teacher.id]);
    });
  });

  describe('administrators of an institution', () => {
    const base = (at: School) => `/admin/institutions/${at.id}/administrators`;
    const add = (at: School, adminEmail: string) =>
      t.post(base(at), {
        bearer: root.bearer,
        body: { adminEmail, adminName: 'Coordinación' },
      });
    const remove = (at: School, membershipId: unknown) =>
      t.delete(`${base(at)}/${String(membershipId)}`, { bearer: root.bearer });
    const list = async (at: School) =>
      (await t.get(base(at), { bearer: root.bearer }))
        .body as unknown as Json[];

    it('adds a second one, who activates the account and replaces the first', async () => {
      const one = await school();
      const email = `${randomUUID()}@school.edu`;
      const reply = await add(one, email.toUpperCase());
      expect(reply.status).toBe(201);
      expect(reply.headers.get('cache-control')).toBe('no-store');
      const token = tokenOf(String(reply.body.activationUrl));
      const activation = await t.post('/auth/activate', {
        body: { token, newPassword: PASSWORD, acceptTerms: true },
      });
      expect(activation.status).toBe(204);
      const second = await login(email);
      const all = await list(one);
      expect(all).toHaveLength(2);
      expect(all[1]).toEqual({
        membershipId: expect.any(String) as string,
        userCode: second.userCode,
        firstName: 'Coordinación',
        lastName: null,
        email,
        status: 'ACTIVE',
        pendingActivation: false,
        joinedAt: expect.stringMatching(/Z$/) as string,
      });

      expect((await remove(one, all[0]?.membershipId)).status).toBe(204);
      expect(await answers(one.admin.bearer, one.id)).toEqual([
        '404 NOT_FOUND',
      ]);
      const own = await t.get(`/institutions/${one.id}`, {
        bearer: second.bearer,
      });
      expect(own.status).toBe(200);
      const last = await remove(one, all[1]?.membershipId);
      expect([last.status, last.body.code]).toEqual([
        409,
        'LAST_INSTITUTION_ADMIN',
      ]);
    });

    it('rejects someone with another role there, but not elsewhere', async () => {
      const [one, two] = [await school(), await school()];
      const [teacher, student] = [await person(), await person()];
      await appoint(one, teacher);
      await enroll(one, student);
      for (const [who, code] of [
        [teacher, 'ALREADY_MEMBER'],
        [student, 'ACTIVE_STUDENT'],
        [one.admin, 'ALREADY_MEMBER'],
      ] as const) {
        const reply = await add(one, who.email);
        expect([reply.status, reply.body.code]).toEqual([409, code]);
      }
      const elsewhere = await add(two, teacher.email);
      expect([elsewhere.status, elsewhere.body.activationUrl]).toEqual([
        201,
        null,
      ]);
    });

    it('always keeps one, with simultaneous removals and account deletions', async () => {
      for (let round = 0; round < 5; round++) {
        const one = await school();
        const other = await person();
        await add(one, other.email);
        const [first, second] = await list(one);
        const removals =
          round % 2 === 0
            ? [
                remove(one, first?.membershipId),
                remove(one, second?.membershipId),
              ]
            : [
                remove(one, first?.membershipId),
                t.delete('/users/me', {
                  bearer: other.bearer,
                  body: { password: PASSWORD },
                }),
              ];
        const statuses = (await Promise.all(removals)).map((r) => r.status);
        expect(statuses.sort()).toEqual([204, 409]);
        expect(await list(one)).toHaveLength(1);
      }
    });

    it('is closed to everyone else, and checks the input', async () => {
      const one = await school();
      const [first] = await list(one);
      const path = base(one);
      for (const [bearer, status] of [
        [one.admin.bearer, 403],
        [undefined, 401],
      ] as const) {
        const replies = [
          await t.get(path, { bearer }),
          await t.post(path, { bearer, body: {} }),
          await t.delete(`${path}/${String(first?.membershipId)}`, { bearer }),
        ];
        expect(replies.map((reply) => reply.status)).toEqual([
          status,
          status,
          status,
        ]);
      }
      expect((await add(one, 'x')).body).toMatchObject({
        details: [{ field: 'adminEmail' }],
      });
      const renewal = await t.post(
        `/admin/institutions/${one.id}/activation-link`,
        { bearer: root.bearer, body: { membershipId: 'x' } },
      );
      expect(renewal.body).toMatchObject({
        details: [{ field: 'membershipId' }],
      });
    });
  });

  describe('logo', () => {
    const upload = async (at: School) => {
      const { body } = await t.post(`/institutions/${at.id}/uploads`, {
        bearer: at.admin.bearer,
        body: { contentType: 'image/png', sizeBytes: PNG.length },
      });
      const response = await fetch(String(body.uploadUrl), {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: new Uint8Array(PNG),
      });
      expect(response.status).toBe(200);
      return String(body.key);
    };
    const save = (at: School, body: unknown) =>
      t.patch(`/institutions/${at.id}`, { bearer: at.admin.bearer, body });

    it('uploads, shows, replaces and deletes it', async () => {
      const one = await school();
      const first = await upload(one);
      const saved = await save(one, { logoKey: first });
      const image = await fetch(String(saved.body.logoUrl));
      expect(Buffer.from(await image.arrayBuffer()).equals(PNG)).toBe(true);
      expect(saved.text).not.toContain('logoKey');
      expect(
        (await membershipsOf(one.admin))[0]?.institution.logoUrl,
      ).toContain('X-Amz-Expires=900');
      await save(one, { logoKey: await upload(one) });
      expect(t.s3.versionsOf(first)).toBe(0);
      expect((await save(one, { logoKey: null })).body.logoUrl).toBeNull();
    });

    it('rejects a logo of another institution and any other field', async () => {
      const [one, two] = [await school(), await school()];
      const key = await upload(one);
      expect((await save(two, { logoKey: key })).status).toBe(400);
      expect(t.s3.versionsOf(key)).toBe(1);
      for (const body of [
        {},
        { logoKey: null, name: 'Otro' },
        { logoKey: 5 },
      ]) {
        expect((await save(two, body)).status).toBe(400);
      }
    });
  });

  describe('administration', () => {
    it('lists, filters, searches and edits', async () => {
      const tag = randomUUID().slice(0, 8);
      const [one, two] = [
        await school(`Uno_% ${tag}`),
        await school(`Dos ${tag}`),
      ];
      await setStatus(one, 'SUSPENDED');
      const list = async (query: string) => {
        const reply = await t.get(`/admin/institutions?${query}`, {
          bearer: root.bearer,
        });
        expect(reply.status).toBe(200);
        return reply.body as unknown as { items: Json[]; total: number };
      };
      const ids = async (query: string) =>
        (await list(query)).items.map((item) => item.id);
      expect(await ids(`search=${tag}`)).toEqual([two.id, one.id]);
      expect(await ids(`search=${tag}&status=SUSPENDED`)).toEqual([one.id]);
      expect(await ids(`search=${two.code.toLowerCase()}`)).toEqual([two.id]);
      expect(await ids(`search=${encodeURIComponent('_% ' + tag)}`)).toEqual([
        one.id,
      ]);
      expect(await list(`search=${tag}&page=2&pageSize=1`)).toMatchObject({
        total: 2,
        items: [{ id: one.id }],
      });

      const edit = (id: string, body: unknown) =>
        t.patch(`/admin/institutions/${id}`, { bearer: root.bearer, body });
      const edited = await edit(two.id, { contactEmail: 'NEW@School.edu' });
      expect(edited.body).toMatchObject({
        name: `Dos ${tag}`,
        contactEmail: 'new@school.edu',
      });
      for (const body of [
        { name: null },
        { contactEmail: '' },
        { code: 'X' },
      ]) {
        expect((await edit(two.id, body)).status).toBe(400);
      }
      expect((await edit(randomUUID(), { name: 'X' })).status).toBe(404);
    });

    it('is closed to everyone else, also to institutions', async () => {
      const one = await school();
      const path = `/admin/institutions/${one.id}`;
      for (const [bearer, status] of [
        [one.admin.bearer, 403],
        [undefined, 401],
      ] as const) {
        const replies = [
          await t.get('/admin/institutions', { bearer }),
          await t.post('/admin/institutions', { bearer, body: {} }),
          await t.patch(path, { bearer, body: { name: 'X' } }),
          await t.post(`${path}/activation-link`, { bearer }),
          await t.patch(`${path}/status`, {
            bearer,
            body: { status: 'ACTIVE' },
          }),
          await t.delete(path, { bearer }),
        ];
        expect(new Set(replies.map((reply) => reply.status))).toEqual(
          new Set([status]),
        );
      }
    });
  });
});
