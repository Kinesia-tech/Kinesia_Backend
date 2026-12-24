import { randomUUID } from 'node:crypto';
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { type AuthApp, startAuthApp } from '../support/auth-app.js';
import { IMAGES } from '../support/images.js';

const PASSWORD = 'first-password';
const PNG = IMAGES['image/png'];

describe('profile, consents and accounts (e2e)', { timeout: 30_000 }, () => {
  let t: AuthApp;

  const person = async (changes: Record<string, string> = {}) => {
    const email = `${randomUUID()}@example.com`;
    const reply = await t.post('/auth/register', {
      body: {
        firstName: 'Ana',
        lastName: 'Pérez',
        email,
        password: PASSWORD,
        birthDate: '1990-05-20',
        acceptTerms: true,
        guardianDeclaration: true,
        ...changes,
      },
    });
    expect(reply.status).toBe(201);
    return {
      email: changes.email ?? email,
      id: reply.body.user?.id ?? '',
      bearer: reply.body.accessToken,
      refresh: reply.refresh,
    };
  };
  const administrator = async () => {
    const account = await person();
    await t.query(`UPDATE users SET platform_role = 'ADMIN' WHERE id = $1`, [
      account.id,
    ]);
    return account;
  };
  /** Leaves only the given administrators active. */
  const onlyAdministrators = (...ids: string[]) =>
    t.query(
      `UPDATE users SET platform_role = 'USER' WHERE NOT (id = ANY($1::uuid[]))`,
      [ids],
    );
  const activeAdministrators = async () =>
    (
      await t.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM users WHERE platform_role = 'ADMIN' AND status = 'ACTIVE'`,
      )
    )[0]?.n;
  const login = (email: string, password = PASSWORD) =>
    t.post('/auth/login', { body: { email, password } });
  const lastAudit = async (id: string) =>
    (
      await t.query<Record<string, unknown>>(
        `SELECT action, actor_user_id, metadata FROM audit_logs
         WHERE entity_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [id],
      )
    )[0];

  beforeAll(async () => {
    t = await startAuthApp();
  });
  afterEach(() => {
    t.s3.state.failing.clear();
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await t.stop();
  });

  describe('PATCH /users/me', () => {
    const update = (bearer: string | undefined, body: unknown) =>
      t.patch('/users/me', { bearer, body });

    it('changes the fields sent and keeps the rest', async () => {
      const { bearer } = await person();
      const reply = await update(bearer, {
        firstName: ' Luz ',
        phone: '+57 (300) 123-4567',
      });
      expect(reply.status).toBe(200);
      expect(reply.body).toMatchObject({
        firstName: 'Luz',
        lastName: 'Pérez',
        phone: '+573001234567',
      });
      expect((await update(bearer, { phone: null })).body.phone).toBeNull();
      const same = await update(bearer, {});
      expect([same.status, same.body.firstName]).toEqual([200, 'Luz']);
    });

    it.each([
      [{ phone: '3001234567' }, 'phone'],
      [{ phone: '+57123' }, 'phone'],
      [{ phone: '' }, 'phone'],
      [{ firstName: null }, 'firstName'],
      [{ lastName: ' ' }, 'lastName'],
      [{ email: 'new@example.com' }, 'email'],
      [{ platformRole: 'ADMIN' }, 'platformRole'],
      [{ status: 'ACTIVE' }, 'status'],
      [{ avatarKey: 5 }, 'avatarKey'],
    ])('rejects %j', async (body, field) => {
      const { bearer } = await person();
      const reply = await update(bearer, body);
      expect(reply.status).toBe(400);
      expect(reply.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field }],
      });
    });
  });

  describe('photo', () => {
    const upload = async (
      bearer: string | undefined,
      body: Buffer = PNG,
      contentType = 'image/png',
    ) => {
      const { status, body: target } = await t.post('/users/me/uploads', {
        bearer,
        body: { contentType, sizeBytes: body.length },
      });
      expect(status).toBe(201);
      const response = await fetch(String(target.uploadUrl), {
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        body: new Uint8Array(body),
      });
      expect(response.status).toBe(200);
      return String(target.key);
    };
    const save = (bearer: string | undefined, avatarKey: string | null) =>
      t.patch('/users/me', { bearer, body: { avatarKey } });

    it.each(Object.entries(IMAGES))(
      'uploads, saves and shows a %s',
      async (type, image) => {
        const { bearer, id } = await person();
        const key = await upload(bearer, image, type);
        expect(key.startsWith(`avatars/${id}/`)).toBe(true);
        const { body } = await save(bearer, key);
        const photo = await fetch(String(body.avatarUrl));
        expect(Buffer.from(await photo.arrayBuffer()).equals(image)).toBe(true);
        // Only the key is stored.
        expect(
          await t.query('SELECT avatar_key FROM users WHERE id = $1', [id]),
        ).toEqual([{ avatar_key: key }]);
        const me = await t.get('/auth/me', { bearer });
        expect(String(me.body.avatarUrl)).toContain('X-Amz-Expires=900');
      },
    );

    it('deletes the previous photo for real, and survives a failed delete', async () => {
      const { bearer, id } = await person();
      const first = await upload(bearer);
      await save(bearer, first);
      const second = await upload(bearer);
      expect((await save(bearer, second)).status).toBe(200);
      expect(t.s3.versionsOf(first)).toBe(0);

      const third = await upload(bearer);
      t.s3.state.failing.add('DELETE');
      expect((await save(bearer, third)).status).toBe(200);
      expect(t.s3.versionsOf(second)).toBe(1);
      expect(
        await t.query('SELECT avatar_key FROM users WHERE id = $1', [id]),
      ).toEqual([{ avatar_key: third }]);
    });

    it("rejects someone else's key and leaves the file alone", async () => {
      const owner = await person();
      const other = await person();
      const key = await upload(owner.bearer);
      const reply = await save(other.bearer, key);
      expect(reply.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field: 'avatarKey' }],
      });
      expect(t.s3.versionsOf(key)).toBe(1);
    });

    it('rejects and deletes a file that is not the image it claims', async () => {
      const { bearer } = await person();
      for (const content of [
        Buffer.from('<html>not an image</html>'),
        IMAGES['image/webp'],
      ]) {
        const key = await upload(bearer, content);
        expect((await save(bearer, key)).status).toBe(400);
        expect(t.s3.versionsOf(key)).toBe(0);
      }
    });

    it.each([
      [{ contentType: 'image/gif', sizeBytes: 10 }, 'contentType'],
      [{ contentType: 'image/svg+xml', sizeBytes: 10 }, 'contentType'],
      [
        { contentType: 'image/png', sizeBytes: 2 * 1024 * 1024 + 1 },
        'sizeBytes',
      ],
      [{ contentType: 'image/png', sizeBytes: 0 }, 'sizeBytes'],
    ])('does not sign an upload for %j', async (body, field) => {
      const { bearer } = await person();
      const reply = await t.post('/users/me/uploads', { bearer, body });
      expect(reply.body).toMatchObject({ details: [{ field }] });
    });

    it('answers 503 and changes nothing when the storage is down', async () => {
      const { bearer } = await person();
      const key = await upload(bearer);
      t.s3.state.failing.add('HEAD');
      const reply = await t.patch('/users/me', {
        bearer,
        body: { avatarKey: key, firstName: 'Otra' },
      });
      expect([reply.status, reply.body.code]).toEqual([
        503,
        'STORAGE_UNAVAILABLE',
      ]);
      const me = await t.get('/auth/me', { bearer });
      expect(me.body).toMatchObject({ firstName: 'Ana', avatarUrl: null });
    });
  });

  it('POST /users/me/password keeps only the device that asked', async () => {
    const { email, bearer, refresh } = await person();
    const other = await login(email);
    const wrong = await t.post('/users/me/password', {
      bearer,
      body: { currentPassword: 'wrong', newPassword: 'second-password' },
    });
    // Not a 401: the frontend would refresh the session and try again.
    expect(wrong.status).toBe(400);
    expect(wrong.body).toMatchObject({
      details: [{ field: 'currentPassword' }],
    });

    const reply = await t.post('/users/me/password', {
      bearer,
      body: { currentPassword: PASSWORD, newPassword: 'second-password' },
    });
    expect(reply.status).toBe(200);
    expect(reply.headers.get('set-cookie')).toContain('Path=/api/v1/auth');
    for (const old of [refresh, other.refresh]) {
      expect((await t.post('/auth/refresh', { refresh: old })).status).toBe(
        401,
      );
    }
    expect(
      (await t.post('/auth/refresh', { refresh: reply.refresh })).status,
    ).toBe(200);
    expect((await login(email)).status).toBe(401);
    expect((await login(email, 'second-password')).status).toBe(200);
  });

  describe('DELETE /users/me', () => {
    const remove = (bearer: string | undefined, password = PASSWORD) =>
      t.delete('/users/me', { bearer, body: { password } });

    it('needs the password, ends the access and keeps the data', async () => {
      const { id, email, bearer, refresh } = await person();
      expect((await remove(bearer, 'wrong')).status).toBe(400);
      expect((await remove(bearer)).status).toBe(204);
      expect((await t.get('/auth/me', { bearer })).status).toBe(401);
      expect((await t.post('/auth/refresh', { refresh })).status).toBe(401);
      expect((await login(email)).status).toBe(401);
      const [row] = await t.query(
        'SELECT status, email, deleted_at IS NOT NULL AS dated FROM users WHERE id = $1',
        [id],
      );
      expect(row).toEqual({ status: 'DELETED', email, dated: true });
      expect(await lastAudit(id)).toMatchObject({
        action: 'user.deleted',
        actor_user_id: id,
      });
      // The email stays taken.
      const again = await t.post('/auth/register', {
        body: {
          firstName: 'A',
          lastName: 'B',
          email,
          password: PASSWORD,
          birthDate: '1990-01-01',
          acceptTerms: true,
        },
      });
      expect(again.body.code).toBe('EMAIL_TAKEN');
    });

    it('keeps one administrator even with simultaneous requests', async () => {
      const [one, two, three] = [
        await administrator(),
        await administrator(),
        await administrator(),
      ];
      await onlyAdministrators(one.id, two.id, three.id);
      const replies = await Promise.all(
        [one, two, three].map(({ bearer }) => remove(bearer)),
      );
      expect(replies.map((reply) => reply.status).sort()).toEqual([
        204, 204, 409,
      ]);
      expect(replies.find((reply) => reply.status === 409)?.body.code).toBe(
        'LAST_ADMINISTRATOR',
      );
      expect(await activeAdministrators()).toBe(1);
    });
  });

  describe('administration', () => {
    const setStatus = (bearer: string | undefined, id: string, body: unknown) =>
      t.patch(`/admin/users/${id}/status`, { bearer, body });

    it.each([
      ['SUSPENDED', 'ACCOUNT_SUSPENDED', 'user.suspended'],
      ['BANNED', 'ACCOUNT_BANNED', 'user.banned'],
    ])(
      '%s cuts the access at once and keeps the reason',
      async (status, code, action) => {
        const admin = await administrator();
        const { id, email, bearer, refresh } = await person();
        const reply = await setStatus(admin.bearer, id, {
          status,
          reason: ' Insultos ',
        });
        expect(reply.status).toBe(200);
        expect(reply.body).toMatchObject({ id, status });
        const me = await t.get('/auth/me', { bearer });
        expect([me.status, me.body.code]).toEqual([403, code]);
        expect(await lastAudit(id)).toEqual({
          action,
          actor_user_id: admin.id,
          metadata: { from: 'ACTIVE', to: status, reason: 'Insultos' },
        });

        expect(
          (await setStatus(admin.bearer, id, { status: 'ACTIVE' })).status,
        ).toBe(200);
        expect((await t.post('/auth/refresh', { refresh })).status).toBe(401);
        expect((await login(email)).status).toBe(200);
      },
    );

    it('deletes with an optional reason, and only reactivation brings it back', async () => {
      const admin = await administrator();
      const { id, email } = await person();
      const remove = (options = {}) =>
        t.delete(`/admin/users/${id}`, { bearer: admin.bearer, ...options });
      expect((await remove({ body: { reason: 'Duplicada' } })).status).toBe(
        204,
      );
      expect(await lastAudit(id)).toMatchObject({
        action: 'user.deleted',
        metadata: { reason: 'Duplicada' },
      });
      expect((await remove()).status).toBe(204);
      const suspend = await setStatus(admin.bearer, id, {
        status: 'SUSPENDED',
      });
      expect([suspend.status, suspend.body.code]).toEqual([
        409,
        'ACCOUNT_DELETED',
      ]);
      const back = await setStatus(admin.bearer, id, { status: 'ACTIVE' });
      expect(back.body).toMatchObject({ status: 'ACTIVE', deletedAt: null });
      expect((await login(email)).status).toBe(200);
      expect((await remove()).status).toBe(204);
    });

    it('does not act on the own account, unknown accounts or bad input', async () => {
      const { id, bearer } = await administrator();
      for (const status of ['SUSPENDED', 'BANNED', 'ACTIVE']) {
        const reply = await setStatus(bearer, id, { status });
        expect([reply.status, reply.body.code]).toEqual([409, 'OWN_ACCOUNT']);
      }
      expect((await t.delete(`/admin/users/${id}`, { bearer })).body.code).toBe(
        'OWN_ACCOUNT',
      );
      expect(
        (await setStatus(bearer, randomUUID(), { status: 'BANNED' })).status,
      ).toBe(404);
      expect((await setStatus(bearer, 'x', { status: 'BANNED' })).status).toBe(
        400,
      );
      const other = await person();
      expect(
        (await setStatus(bearer, other.id, { status: 'DELETED' })).status,
      ).toBe(400);
      expect(
        (
          await setStatus(bearer, other.id, {
            status: 'BANNED',
            reason: 'x'.repeat(301),
          })
        ).status,
      ).toBe(400);
    });

    it('two administrators who ban each other at once cannot both succeed', async () => {
      for (let round = 0; round < 5; round++) {
        const one = await administrator();
        const two = await administrator();
        await onlyAdministrators(one.id, two.id);
        const replies = await Promise.all([
          setStatus(one.bearer, two.id, { status: 'BANNED' }),
          setStatus(two.bearer, one.id, { status: 'BANNED' }),
        ]);
        expect(replies.map((reply) => reply.status).sort()).toEqual([200, 403]);
        expect(await activeAdministrators()).toBe(1);
      }
    });

    it('banning and leaving at the same time never leaves zero administrators', async () => {
      for (let round = 0; round < 5; round++) {
        const one = await administrator();
        const two = await administrator();
        await onlyAdministrators(one.id, two.id);
        await Promise.all([
          setStatus(one.bearer, two.id, { status: 'SUSPENDED' }),
          t.delete('/users/me', {
            bearer: one.bearer,
            body: { password: PASSWORD },
          }),
          t.delete('/users/me', {
            bearer: two.bearer,
            body: { password: PASSWORD },
          }),
        ]);
        expect(await activeAdministrators()).toBe(1);
      }
    });

    it('lists, filters, searches and pages without private data', async () => {
      const admin = await administrator();
      const tag = randomUUID().slice(0, 8);
      const zoe = await person({ firstName: 'Zoe', lastName: `Ríos ${tag}` });
      const max = await person({
        firstName: 'Max',
        lastName: `A_b% ${tag}`,
        email: `m-${tag}@example.com`,
      });
      await setStatus(admin.bearer, max.id, { status: 'SUSPENDED' });
      const list = async (query: string) => {
        const reply = await t.get(`/admin/users?${query}`, {
          bearer: admin.bearer,
        });
        expect(reply.status).toBe(200);
        return reply.body as unknown as {
          items: Record<string, unknown>[];
          total: number;
          page: number;
          pageSize: number;
        };
      };
      const ids = async (query: string) =>
        (await list(query)).items.map((item) => item.id);

      expect(await ids(`search=${tag}`)).toEqual([max.id, zoe.id]);
      expect(await ids(`search=zoe r%C3%ADos ${tag}`)).toEqual([zoe.id]);
      expect(await ids(`search=M-${tag}@EXAMPLE`)).toEqual([max.id]);
      expect(await ids(`search=${tag}&status=SUSPENDED`)).toEqual([max.id]);
      expect(await ids(`search=${tag}&role=ADMIN`)).toEqual([]);
      // Wildcards are searched as written.
      expect(await ids(`search=${encodeURIComponent('_b%')}`)).toEqual([
        max.id,
      ]);
      expect(await ids(`search=${encodeURIComponent('\\')}`)).toEqual([]);
      const admins = await list('role=ADMIN');
      expect(admins.items.every((item) => item.platformRole === 'ADMIN')).toBe(
        true,
      );

      const second = await list(`search=${tag}&page=2&pageSize=1`);
      expect(second).toMatchObject({ page: 2, pageSize: 1, total: 2 });
      expect(second.items).toHaveLength(1);
      expect(Object.keys(second.items[0] ?? {}).sort()).toEqual([
        'createdAt',
        'deletedAt',
        'email',
        'firstName',
        'id',
        'lastName',
        'platformRole',
        'status',
        'userCode',
      ]);
      for (const query of ['status=X', 'role=TEACHER', 'pageSize=101']) {
        const reply = await t.get(`/admin/users?${query}`, {
          bearer: admin.bearer,
        });
        expect(reply.status).toBe(400);
      }
    });

    it('is closed to everyone else', async () => {
      const { bearer, id } = await person();
      const target = await person();
      for (const [token, status] of [
        [bearer, 403],
        [undefined, 401],
      ] as const) {
        expect((await t.get('/admin/users', { bearer: token })).status).toBe(
          status,
        );
        expect(
          (await setStatus(token, target.id, { status: 'BANNED' })).status,
        ).toBe(status);
        expect(
          (await t.delete(`/admin/users/${target.id}`, { bearer: token }))
            .status,
        ).toBe(status);
      }
      expect(id).not.toBe(target.id);
    });
  });

  describe('camera consent', () => {
    const notice = async () => {
      const reply = await t.get('/legal/documents/current');
      const documents = reply.body as unknown as { id: string; type: string }[];
      const find = (type: string) => documents.find((d) => d.type === type)?.id;
      return { camera: find('CAMERA'), terms: find('TERMS_AND_PRIVACY') };
    };
    const accept = (bearer: string | undefined, documentId: unknown) =>
      t.post('/legal/consents/camera', { bearer, body: { documentId } });

    it('accepts, shows, withdraws and accepts again', async () => {
      const { bearer } = await person({ birthDate: '2015-01-01' });
      const { camera } = await notice();
      expect((await t.get('/auth/me', { bearer })).body.cameraConsent).toBe(
        false,
      );
      expect((await accept(bearer, camera)).status).toBe(201);
      expect((await t.get('/auth/me', { bearer })).body.cameraConsent).toBe(
        true,
      );
      for (let i = 0; i < 2; i++) {
        expect(
          (await t.delete('/legal/consents/camera', { bearer })).status,
        ).toBe(204);
      }
      expect((await t.get('/auth/me', { bearer })).body.cameraConsent).toBe(
        false,
      );
      await accept(bearer, camera);
      const history = await t.get('/legal/consents', { bearer });
      expect(history.body).toMatchObject([
        { type: 'CAMERA', acceptedAs: 'LEGAL_GUARDIAN', revokedAt: null },
        { type: 'CAMERA', revokedAt: expect.any(String) as string },
        { type: 'TERMS_AND_PRIVACY', version: '1.0', revokedAt: null },
      ]);
    });

    it('creates one consent even with simultaneous requests', async () => {
      const { bearer, id } = await person();
      const { camera } = await notice();
      const replies = await Promise.all(
        [1, 2, 3, 4].map(() => accept(bearer, camera)),
      );
      expect(replies.map((reply) => reply.status)).toEqual([
        201, 201, 201, 201,
      ]);
      const rows = await t.query(
        `SELECT accepted_as FROM legal_consents WHERE user_id = $1 AND document_id = $2`,
        [id, camera],
      );
      expect(rows).toEqual([{ accepted_as: 'SELF' }]);
    });

    it('rejects a notice that is not the current one', async () => {
      const { bearer } = await person();
      const { camera, terms } = await notice();
      const extra = await accept(bearer, camera);
      expect(extra.status).toBe(201);
      await t.query(
        `INSERT INTO legal_documents (type, version, title, body, published_at)
         VALUES ('CAMERA', '9.9', 'Nuevo', 'Texto', now() + interval '1 second')`,
      );
      for (const id of [camera, terms, randomUUID()]) {
        const reply = await accept(bearer, id);
        expect([reply.status, reply.body.code]).toEqual([
          409,
          'DOCUMENT_NOT_CURRENT',
        ]);
      }
      expect((await accept(bearer, 'x')).status).toBe(400);
      // A new version needs a new acceptance.
      expect((await t.get('/auth/me', { bearer })).body.cameraConsent).toBe(
        false,
      );
      await t.query(`DELETE FROM legal_documents WHERE version = '9.9'`);
    });
  });
});
