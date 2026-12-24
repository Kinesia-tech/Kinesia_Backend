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
import { PasswordLinkService } from '../../src/modules/auth/application/password-link.service.js';
import { PasswordTokenPurpose } from '../../src/modules/auth/domain/password-token.js';
import { FORGOT_PASSWORD_RESPONSE_MS } from '../../src/modules/auth/presentation/auth.controller.js';
import {
  type AuthApp,
  ORIGIN,
  startAuthApp,
  tokenOf,
} from '../support/auth-app.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const PASSWORD = 'first-password';

const student = (changes: Record<string, unknown> = {}) => ({
  firstName: 'Ana',
  lastName: 'Pérez',
  email: `${randomUUID()}@example.com`,
  password: PASSWORD,
  birthDate: '1990-05-20',
  acceptTerms: true,
  ...changes,
});

describe('auth (e2e)', { timeout: 30_000 }, () => {
  let t: AuthApp;

  const register = async (changes: Record<string, unknown> = {}) => {
    const body = student(changes);
    const reply = await t.post('/auth/register', { body });
    expect(reply.status).toBe(201);
    return { ...reply, email: body.email, id: reply.body.user?.id ?? '' };
  };
  const login = (email: string, password = PASSWORD) =>
    t.post('/auth/login', { body: { email, password } });
  const setStatus = (id: string, status: string) =>
    t.query('UPDATE users SET status = $2 WHERE id = $1', [id, status]);
  const countUsers = async () =>
    (await t.query<{ n: number }>('SELECT count(*)::int AS n FROM users'))[0]
      ?.n;

  beforeAll(async () => {
    t = await startAuthApp();
  });
  afterEach(() => {
    t.clock.reset();
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await t.stop();
  });

  describe('POST /auth/register', () => {
    it('creates a student, its consent and its session', async () => {
      const reply = await register({ email: ' Ana.Perez@Example.com ' });
      expect(reply.body.user).toEqual({
        id: reply.id,
        userCode: expect.stringMatching(/^KIN-[2-9A-HJ-NP-Z]{6}$/) as string,
        firstName: 'Ana',
        lastName: 'Pérez',
        email: 'ana.perez@example.com',
        phone: null,
        birthDate: '1990-05-20',
        avatarUrl: null,
        platformRole: 'USER',
        memberships: [],
        cameraConsent: false,
      });
      expect(Object.keys(reply.body).sort()).toEqual(['accessToken', 'user']);
      expect(reply.headers.get('cache-control')).toBe('no-store');

      const cookie = reply.headers.get('set-cookie') ?? '';
      expect(cookie).toMatch(/; Max-Age=604800;/);
      expect(cookie).toMatch(/; Path=\/api\/v1\/auth;/);
      expect(cookie).toMatch(/; HttpOnly/);
      expect(cookie).toMatch(/; SameSite=Lax/);

      expect(
        await t.query(
          `SELECT d.type, d.version, c.accepted_as, a.action, a.actor_user_id = c.user_id AS own
           FROM legal_consents c JOIN legal_documents d ON d.id = c.document_id
           JOIN audit_logs a ON a.entity_id = c.id WHERE c.user_id = $1`,
          [reply.id],
        ),
      ).toEqual([
        {
          type: 'TERMS_AND_PRIVACY',
          version: '1.0',
          accepted_as: 'SELF',
          action: 'legal_consent.accepted',
          own: true,
        },
      ]);
    });

    it('stores hashes, never the password or the refresh token', async () => {
      const { id, refresh } = await register();
      const [row] = await t.query<Record<string, string>>(
        `SELECT u.password_hash, r.token_hash FROM users u
         JOIN refresh_tokens r ON r.user_id = u.id WHERE u.id = $1`,
        [id],
      );
      expect(row?.password_hash).toMatch(/^\$argon2id\$/);
      expect(row?.token_hash).toMatch(/^[0-9a-f]{64}$/);
      expect(row?.token_hash).not.toBe(refresh);
    });

    it('requires the declaration for a minor and creates nothing without it', async () => {
      const before = await countUsers();
      const body = student({ birthDate: '2015-01-01' });
      for (const guardianDeclaration of [undefined, false]) {
        const reply = await t.post('/auth/register', {
          body: { ...body, guardianDeclaration },
        });
        expect(reply.status).toBe(400);
        expect(reply.body.code).toBe('GUARDIAN_DECLARATION_REQUIRED');
      }
      expect(await countUsers()).toBe(before);

      const { id } = await register({ ...body, guardianDeclaration: true });
      expect(
        await t.query(
          'SELECT accepted_as FROM legal_consents WHERE user_id = $1',
          [id],
        ),
      ).toEqual([{ accepted_as: 'LEGAL_GUARDIAN' }]);
    });

    it('counts "today" in Bogota: turning 18 today is enough, tomorrow is not', async () => {
      // Already December 24 in UTC, still December 23 at 10 p.m. in Bogota.
      t.clock.set('2026-12-24T03:00:00Z');
      await register({ birthDate: '2008-12-23' });
      const tomorrow = await t.post('/auth/register', {
        body: student({ birthDate: '2008-12-24' }),
      });
      expect(tomorrow.body.code).toBe('GUARDIAN_DECLARATION_REQUIRED');
      const future = await t.post('/auth/register', {
        body: student({ birthDate: '2026-12-24' }),
      });
      expect(future.body).toMatchObject({
        code: 'VALIDATION_ERROR',
        details: [{ field: 'birthDate' }],
      });
    });

    it.each([
      [{ birthDate: '2001-02-29' }, 'birthDate', 'exista'],
      [{ birthDate: 20010101 }, 'birthDate', 'texto'],
      [{ email: 'ana' }, 'email', 'correo válido'],
      [{ email: undefined }, 'email', 'correo válido'],
      [{ password: 'short' }, 'password', 'al menos 8'],
      [{ password: undefined }, 'password', 'texto'],
      [{ password: 'x'.repeat(129) }, 'password', 'máximo 128'],
      [{ firstName: '   ' }, 'firstName', 'obligatorio'],
      [{ acceptTerms: false }, 'acceptTerms', 'aceptar los términos'],
      [{ platformRole: 'ADMIN' }, 'platformRole', 'no está permitido'],
    ])(
      'rejects %j with one Spanish message',
      async (change, field, message) => {
        const reply = await t.post('/auth/register', { body: student(change) });
        expect(reply.status).toBe(400);
        expect(reply.body).toMatchObject({
          code: 'VALIDATION_ERROR',
          details: [
            { field, messages: [expect.stringContaining(message) as string] },
          ],
        });
        expect(reply.refresh).toBeUndefined();
      },
    );

    it('rejects a repeated email with other case, also at the same time', async () => {
      const { email } = await register();
      const repeated = await t.post('/auth/register', {
        body: student({ email: email.toUpperCase() }),
      });
      expect([repeated.status, repeated.body.code]).toEqual([
        409,
        'EMAIL_TAKEN',
      ]);

      const body = student();
      const replies = await Promise.all(
        [1, 2, 3].map(() => t.post('/auth/register', { body })),
      );
      expect(replies.map((reply) => reply.status).sort()).toEqual([
        201, 409, 409,
      ]);
    });

    it('does not create accounts without published terms', async () => {
      await t.query(`UPDATE legal_documents SET published_at = NULL`);
      const before = await countUsers();
      const reply = await t.post('/auth/register', { body: student() });
      await t.query(`UPDATE legal_documents SET published_at = now()`);
      expect([reply.status, reply.body.code]).toEqual([
        503,
        'TERMS_NOT_AVAILABLE',
      ]);
      expect(await countUsers()).toBe(before);
    });
  });

  describe('POST /auth/login', () => {
    it('answers the same for an unknown email and a wrong password', async () => {
      const { email } = await register();
      const wrong = await login(email, 'wrong-password');
      const unknown = await login('nobody@example.com', 'wrong-password');
      const strip = ({ body }: typeof wrong) => ({ ...body, timestamp: null });
      expect(wrong.status).toBe(401);
      expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
      expect(strip(unknown)).toEqual(strip(wrong));
      expect(unknown.status).toBe(wrong.status);
      expect((await login(email.toUpperCase())).status).toBe(200);
    });

    it('takes a similar time in both cases', async () => {
      const { email } = await register();
      const measure = async (address: string) => {
        const start = performance.now();
        await login(address, 'wrong-password');
        return performance.now() - start;
      };
      const wrong: number[] = [];
      const unknown: number[] = [];
      // Alternated, so a busy moment affects both.
      for (let i = 0; i < 15; i++) {
        wrong.push(await measure(email));
        unknown.push(await measure('nobody@example.com'));
      }
      const median = (values: number[]) =>
        values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
      const ratio = median(unknown) / median(wrong);
      // Without the decoy hash the unknown email would answer many times faster.
      expect(ratio).toBeGreaterThan(0.6);
      expect(ratio).toBeLessThan(1.7);
    });

    it.each([
      ['SUSPENDED', 403, 'ACCOUNT_SUSPENDED'],
      ['BANNED', 403, 'ACCOUNT_BANNED'],
      ['DELETED', 401, 'INVALID_CREDENTIALS'],
    ])(
      'reveals %s only with the right password',
      async (status, http, code) => {
        const { email, id } = await register();
        await setStatus(id, status);
        const right = await login(email);
        expect([right.status, right.body.code]).toEqual([http, code]);
        expect(right.refresh).toBeUndefined();
        expect((await login(email, 'wrong-password')).body.code).toBe(
          'INVALID_CREDENTIALS',
        );
      },
    );
  });

  describe('POST /auth/refresh', () => {
    const refresh = (token: string | undefined) =>
      t.post('/auth/refresh', { refresh: token });

    it('rotates the cookie and gives a working access token', async () => {
      const first = await register();
      const second = await refresh(first.refresh);
      expect(second.status).toBe(200);
      expect(second.refresh).toBeDefined();
      expect(second.refresh).not.toBe(first.refresh);
      const me = await t.get('/auth/me', { bearer: second.body.accessToken });
      expect(me.body).toEqual(second.body.user);
    });

    it('keeps the session when several tabs refresh at the same time', async () => {
      const { refresh: cookie, id } = await register();
      const tabs = await Promise.all(
        Array.from({ length: 8 }, () => refresh(cookie)),
      );
      expect(tabs.map((tab) => tab.status)).toEqual(Array(8).fill(200));
      expect(new Set(tabs.map((tab) => tab.refresh)).size).toBe(8);
      const [families] = await t.query(
        `SELECT count(DISTINCT family_id)::int AS families, count(*)::int AS tokens,
                count(rotated_at)::int AS rotated, count(revoked_at)::int AS revoked
         FROM refresh_tokens WHERE user_id = $1`,
        [id],
      );
      expect(families).toEqual({
        families: 1,
        tokens: 9,
        rotated: 1,
        revoked: 0,
      });
      // Whatever cookie the browser kept, it still works.
      const next = await Promise.all(tabs.map((tab) => refresh(tab.refresh)));
      expect(next.map((reply) => reply.status)).toEqual(Array(8).fill(200));
    });

    it('revokes the whole family, and only it, when a token is reused later', async () => {
      const stolen = await register();
      const other = await login(stolen.email);
      const current = await refresh(stolen.refresh);
      t.clock.advance(11 * SECOND);
      const reused = await refresh(stolen.refresh);
      expect([reused.status, reused.body.code]).toEqual([401, 'UNAUTHORIZED']);
      expect((await refresh(current.refresh)).status).toBe(401);
      expect((await refresh(other.refresh)).status).toBe(200);
    });

    it('leaves no live token when reuse and rotation happen at once', async () => {
      const { refresh: old, id } = await register();
      const current = await refresh(old);
      t.clock.advance(11 * SECOND);
      await Promise.all([
        refresh(old),
        refresh(current.refresh),
        refresh(old),
        refresh(current.refresh),
      ]);
      expect(
        await t.query(
          'SELECT id FROM refresh_tokens WHERE user_id = $1 AND revoked_at IS NULL',
          [id],
        ),
      ).toEqual([]);
    });

    it('lasts 7 days without use', async () => {
      const { refresh: cookie } = await register();
      t.clock.advance(7 * 24 * HOUR + SECOND);
      expect((await refresh(cookie)).status).toBe(401);
    });

    it('rejects a missing or unknown cookie, and blocked accounts', async () => {
      expect((await refresh(undefined)).status).toBe(401);
      expect((await refresh('unknown')).status).toBe(401);
      const { refresh: cookie, id } = await register();
      await setStatus(id, 'SUSPENDED');
      const blocked = await refresh(cookie);
      expect([blocked.status, blocked.body.code]).toEqual([
        403,
        'ACCOUNT_SUSPENDED',
      ]);
    });
  });

  it.each(['/auth/refresh', '/auth/logout'])(
    '%s only accepts an allowed Origin',
    async (path) => {
      const { refresh } = await register();
      for (const origin of [
        null,
        'https://evil.example.com',
        `${ORIGIN}.evil.com`,
        'null',
      ]) {
        const reply = await t.post(path, { refresh, origin });
        expect([reply.status, reply.body.code]).toEqual([
          403,
          'ORIGIN_NOT_ALLOWED',
        ]);
        expect(reply.refresh).toBeUndefined();
      }
      // The rejected attempts changed nothing.
      expect((await t.post('/auth/refresh', { refresh })).status).toBe(200);
    },
  );

  describe('logout', () => {
    it('closes this session, deletes the cookie and can be repeated', async () => {
      const one = await register();
      const two = await login(one.email);
      const reply = await t.post('/auth/logout', { refresh: one.refresh });
      expect(reply.status).toBe(204);
      expect(reply.headers.get('set-cookie')).toMatch(
        /^kinesia_rt=; Path=\/api\/v1\/auth; Expires=Thu, 01 Jan 1970/,
      );
      expect(
        (await t.post('/auth/refresh', { refresh: one.refresh })).status,
      ).toBe(401);
      expect(
        (await t.post('/auth/refresh', { refresh: two.refresh })).status,
      ).toBe(200);
      expect(
        (await t.post('/auth/logout', { refresh: one.refresh })).status,
      ).toBe(204);
      expect((await t.post('/auth/logout')).status).toBe(204);
    });

    it('logout-all closes every session of the person', async () => {
      const one = await register();
      const two = await login(one.email);
      const other = await register();
      expect((await t.post('/auth/logout-all')).status).toBe(401);
      const reply = await t.post('/auth/logout-all', {
        bearer: one.body.accessToken,
      });
      expect(reply.status).toBe(204);
      for (const refresh of [one.refresh, two.refresh]) {
        expect((await t.post('/auth/refresh', { refresh })).status).toBe(401);
      }
      expect(
        (await t.post('/auth/refresh', { refresh: other.refresh })).status,
      ).toBe(200);
    });
  });

  describe('guards', () => {
    it('needs a valid token on every route that is not public', async () => {
      const { body } = await register();
      const token = body.accessToken ?? '';
      const [header, payload] = token.split('.');
      const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${payload}.`;
      for (const bearer of [
        undefined,
        'x',
        `${header}.${payload}.x`,
        unsigned,
      ]) {
        const reply = await t.get('/probe/private', { bearer });
        expect([reply.status, reply.body.code]).toEqual([401, 'UNAUTHORIZED']);
      }
      expect((await t.get('/probe/private', { bearer: token })).status).toBe(
        200,
      );
    });

    it('puts only the user id and the role in a 15 minute token', async () => {
      const { body, id } = await register();
      const payload = JSON.parse(
        Buffer.from(
          body.accessToken?.split('.')[1] ?? '',
          'base64url',
        ).toString(),
      ) as Record<string, number>;
      expect(payload).toEqual({
        sub: id,
        platformRole: 'USER',
        iat: expect.any(Number) as number,
        exp: (payload.iat ?? 0) + 900,
      });
      t.clock.advance(15 * MINUTE + SECOND);
      expect(
        (await t.get('/auth/me', { bearer: body.accessToken })).status,
      ).toBe(401);
    });

    it.each([
      ['SUSPENDED', 403, 'ACCOUNT_SUSPENDED'],
      ['BANNED', 403, 'ACCOUNT_BANNED'],
      ['DELETED', 401, 'UNAUTHORIZED'],
    ])(
      'stops a %s account at once with a valid token',
      async (status, http, code) => {
        const { body, id } = await register();
        await setStatus(id, status);
        const reply = await t.get('/auth/me', { bearer: body.accessToken });
        expect([reply.status, reply.body.code]).toEqual([http, code]);
      },
    );

    it('takes the administrator role from the database, not from the token', async () => {
      const { body, id, email } = await register();
      const bearer = body.accessToken;
      expect((await t.get('/probe/admin', { bearer })).body.code).toBe(
        'FORBIDDEN',
      );
      await t.query(`UPDATE users SET platform_role = 'ADMIN' WHERE id = $1`, [
        id,
      ]);
      expect((await t.get('/probe/admin', { bearer })).status).toBe(200);
      const admin = await login(email);
      await t.query(`UPDATE users SET platform_role = 'USER' WHERE id = $1`, [
        id,
      ]);
      expect(
        (await t.get('/probe/admin', { bearer: admin.body.accessToken }))
          .status,
      ).toBe(403);
    });
  });

  describe('password recovery', () => {
    const forgot = (email: string) =>
      t.post('/auth/forgot-password', { body: { email } });
    const reset = (token: string, newPassword = 'second-password') =>
      t.post('/auth/reset-password', { body: { token, newPassword } });
    /** Skips the fixed waiting time of the endpoint. */
    const createLink = (id: string, purpose = PasswordTokenPurpose.Reset) =>
      t.app.get(PasswordLinkService).create(id, purpose);

    it('answers the same, in the same time, for any email', async () => {
      const { email } = await register();
      // A slow provider must not show either.
      vi.spyOn(t.mail, 'deliver').mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 700));
      });
      const timed = async (address: string) => {
        const start = performance.now();
        const { status, text } = await forgot(address);
        return { status, text, ms: performance.now() - start };
      };
      const [known, unknown] = await Promise.all([
        timed(email),
        timed('nobody@example.com'),
      ]);
      expect([known.status, known.text]).toEqual([202, '']);
      expect([unknown.status, unknown.text]).toEqual([202, '']);
      expect(known.ms).toBeGreaterThanOrEqual(FORGOT_PASSWORD_RESPONSE_MS - 20);
      expect(Math.abs(known.ms - unknown.ms)).toBeLessThan(200);
    });

    it('sends a link that sets a password once and closes the sessions', async () => {
      const { email, refresh } = await register();
      t.mail.sent.length = 0;
      await forgot(email.toUpperCase());
      expect(t.mail.sent).toHaveLength(1);
      expect(t.mail.sent[0]).toMatchObject({ to: email });
      expect(t.mail.sent[0]?.text).toContain(`${ORIGIN}/reset-password?token=`);

      const token = tokenOf(t.mail.sent[0]);
      expect((await reset(token)).status).toBe(204);
      expect((await t.post('/auth/refresh', { refresh })).status).toBe(401);
      expect((await login(email)).status).toBe(401);
      expect((await login(email, 'second-password')).status).toBe(200);
      const again = await reset(token, 'third-password');
      expect([again.status, again.body.code]).toEqual([
        400,
        'INVALID_OR_EXPIRED_LINK',
      ]);
    });

    it('keeps the link when the email fails', async () => {
      const { email, id } = await register();
      vi.spyOn(t.mail, 'deliver').mockRejectedValue(new Error('smtp down'));
      expect((await forgot(email)).status).toBe(202);
      expect(
        await t.query(
          'SELECT purpose FROM password_tokens WHERE user_id = $1',
          [id],
        ),
      ).toEqual([{ purpose: 'RESET' }]);
    });

    it('expires after an hour, and using a link cancels the others', async () => {
      const { id } = await register();
      const [one, two] = [await createLink(id), await createLink(id)];
      t.clock.advance(HOUR + SECOND);
      expect((await reset(tokenOf(one))).status).toBe(400);
      t.clock.reset();
      expect((await reset(tokenOf(one))).status).toBe(204);
      expect((await reset(tokenOf(two))).status).toBe(400);
      expect((await reset('unknown')).status).toBe(400);
    });

    it('accepts a link only once when used at the same time', async () => {
      const { id } = await register();
      const token = tokenOf(await createLink(id));
      const replies = await Promise.all(
        [1, 2, 3, 4].map((n) => reset(token, `new-password-${n}`)),
      );
      expect(replies.map((reply) => reply.status).sort()).toEqual([
        204, 400, 400, 400,
      ]);
    });

    it('leaves no session of the old password when login and reset coincide', async () => {
      const { id, email } = await register();
      const token = tokenOf(await createLink(id));
      const logins = [1, 2, 3].map(() => login(email));
      await Promise.all([reset(token), ...logins]);
      for (const { refresh } of await Promise.all(logins)) {
        if (!refresh) continue;
        expect((await t.post('/auth/refresh', { refresh })).status).toBe(401);
      }
    });

    it('activates an account with its first password and the terms', async () => {
      const { id, email } = await register();
      // As stage 4 will create it: no password and no consent yet.
      await t.query('UPDATE users SET password_hash = NULL WHERE id = $1', [
        id,
      ]);
      await t.query('DELETE FROM legal_consents WHERE user_id = $1', [id]);
      const link = await createLink(id, PasswordTokenPurpose.Activation);
      expect(link).toContain(`${ORIGIN}/activate?token=`);
      const body = { token: tokenOf(link), newPassword: 'chosen-password' };

      expect((await login(email)).status).toBe(401);
      expect((await reset(body.token)).status).toBe(400);
      const refused = await t.post('/auth/activate', {
        body: { ...body, acceptTerms: false },
      });
      expect(refused.body).toMatchObject({
        details: [{ field: 'acceptTerms' }],
      });

      const accept = () =>
        t.post('/auth/activate', { body: { ...body, acceptTerms: true } });
      t.clock.advance(7 * 24 * HOUR + SECOND);
      expect((await accept()).body.code).toBe('INVALID_OR_EXPIRED_LINK');
      t.clock.reset();
      expect((await accept()).status).toBe(204);
      expect((await accept()).status).toBe(400);
      expect(
        await t.query(
          'SELECT accepted_as FROM legal_consents WHERE user_id = $1',
          [id],
        ),
      ).toEqual([{ accepted_as: 'SELF' }]);
      expect((await login(email, 'chosen-password')).status).toBe(200);
    });
  });

  it('GET /legal/documents/current is public', async () => {
    const reply = await t.get('/legal/documents/current');
    expect(reply.status).toBe(200);
    expect(reply.body).toMatchObject([
      { type: 'TERMS_AND_PRIVACY', version: '1.0' },
      { type: 'CAMERA', version: '1.0', title: 'Aviso de uso de la cámara' },
    ]);
  });
});

describe('auth rate limits and logs (e2e)', { timeout: 30_000 }, () => {
  let t: AuthApp;

  beforeAll(async () => {
    t = await startAuthApp({ rateLimit: true });
  });
  afterAll(async () => {
    await t.stop();
  });

  it('writes no password, token, cookie, link or email to the logs', async () => {
    const written: string[] = [];
    const capture = (chunk: unknown) => {
      written.push(String(chunk));
      return true;
    };
    const spies = [
      vi.spyOn(process.stdout, 'write').mockImplementation(capture),
      vi.spyOn(process.stderr, 'write').mockImplementation(capture),
      ...(['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
        vi.spyOn(console, method).mockImplementation((...args) => {
          written.push(args.map(String).join(' '));
        }),
      ),
    ];
    const { Logger, ConsoleLogger } = await import('@nestjs/common');
    // Everything the application can log, at the most detailed level.
    t.app.useLogger(new ConsoleLogger({ logLevels: ['verbose'] }));

    const links: string[] = [];
    vi.spyOn(t.mail, 'deliver').mockImplementation((message) => {
      links.push(message.text);
      return Promise.reject(
        new Error(`rejected ${message.to} ${message.text}`),
      );
    });
    const body = student();
    const created = await t.post('/auth/register', { body });
    const refreshed = await t.post('/auth/refresh', {
      refresh: created.refresh,
    });
    await t.post('/auth/login', {
      body: { email: body.email, password: 'wrong-password' },
    });
    await t.post('/auth/forgot-password', { body: { email: body.email } });
    const token = tokenOf(links[0]);
    await t.post('/auth/reset-password', {
      body: { token, newPassword: 'second-password' },
    });
    await t.get(`/nope?token=${token}`);
    // An unexpected database failure is logged with its stack.
    await t.query('ALTER TABLE users RENAME TO users_away');
    const failed = await t.post('/auth/login', {
      body: { email: body.email, password: PASSWORD },
    });
    await t.query('ALTER TABLE users_away RENAME TO users');

    for (const spy of spies) spy.mockRestore();
    Logger.overrideLogger(false);
    vi.restoreAllMocks();

    expect(failed.status).toBe(500);
    const output = written.join('\n');
    // The logs were captured: both failures are there.
    expect(output).toContain('Email not sent');
    expect(output).toContain('Unhandled error on POST /api/v1/auth/login');
    const secrets = {
      password: PASSWORD,
      wrong: 'wrong-password',
      second: 'second-password',
      email: body.email,
      token,
      access: created.body.accessToken,
      refresh: created.refresh,
      rotated: refreshed.refresh,
    };
    for (const [name, secret] of Object.entries(secrets)) {
      expect(secret, name).toBeTruthy();
      expect(output.includes(secret ?? ''), name).toBe(false);
    }
  });

  it.each([
    ['/auth/login', { email: 'nobody@example.com', password: 'x' }, 3],
    ['/auth/reset-password', { token: 'x', newPassword: 'long-enough' }, 4],
  ])('%s allows 5 attempts per minute', async (path, body, left) => {
    // The previous test already spent some of them.
    for (let i = 0; i < left; i++) {
      expect((await t.post(path, { body })).status).not.toBe(429);
    }
    const blocked = await t.post(path, { body });
    expect([blocked.status, blocked.body.code]).toEqual([
      429,
      'TOO_MANY_REQUESTS',
    ]);
  });
});
