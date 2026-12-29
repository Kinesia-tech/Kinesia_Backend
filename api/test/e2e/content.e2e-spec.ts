import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { SEEDS } from '../../src/database/seeds/seeds.js';
import { ImportContentUseCase } from '../../src/modules/content/application/import-content.use-case.js';
import { LocalVideoFolder } from '../../src/modules/content/infrastructure/local-video-folder.js';
import { type AuthApp, startAuthApp } from '../support/auth-app.js';
import { IMAGES } from '../support/images.js';
import { mp4 } from '../support/videos.js';

const PASSWORD = 'first-password';

type Json = Record<string, unknown>;
interface Page {
  items: Json[];
  total: number;
}

describe('content (e2e)', { timeout: 30_000 }, () => {
  let t: AuthApp;
  let admin: string | undefined;
  let student: string | undefined;
  const categories = new Map<string, string>();

  const register = async () => {
    const email = `${randomUUID()}@example.com`;
    const { body } = await t.post('/auth/register', {
      body: {
        firstName: 'Ana',
        lastName: 'Pérez',
        email,
        password: PASSWORD,
        birthDate: '1990-05-20',
        acceptTerms: true,
      },
    });
    return { id: body.user?.id, bearer: body.accessToken };
  };
  const upload = async (
    body: Buffer = mp4({ data: randomUUID() }),
    contentType = 'video/mp4',
    purpose = 'VIDEO',
  ) => {
    const { status, body: target } = await t.post('/admin/uploads', {
      bearer: admin,
      body: { purpose, contentType, sizeBytes: body.length },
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
  const create = (body: Json = {}) =>
    t.post('/admin/contents', {
      bearer: admin,
      body: {
        categoryId: categories.get('saludos'),
        label: `Seña ${randomUUID().slice(0, 8)}`,
        type: 'WORD',
        ...body,
      },
    });
  const patch = (id: unknown, body: Json) =>
    t.patch(`/admin/contents/${String(id)}`, { bearer: admin, body });
  const act = (id: unknown, action: string, body?: Json) =>
    t.post(`/admin/contents/${String(id)}/${action}`, { bearer: admin, body });
  const published = async (body: Json = {}) => {
    const created = await create({ videoKey: await upload(), ...body });
    const reply = await act(created.body.id, 'publish');
    expect(reply.status).toBe(200);
    return reply.body;
  };
  const search = async (query = '') => {
    const reply = await t.get(`/contents?${query}`, { bearer: student });
    expect(reply.status).toBe(200);
    return reply.body as unknown as Page;
  };
  const levels = async () =>
    (await t.get('/levels', { bearer: student })).body as unknown as Json[];
  const outcome = (reply: { status: number; body: { code?: string } }) =>
    `${reply.status} ${reply.body.code ?? ''}`.trim();

  beforeAll(async () => {
    t = await startAuthApp();
    await SEEDS.catalog(t.app, () => undefined);
    await SEEDS.catalog(t.app, () => undefined);
    const root = await register();
    await t.query(`UPDATE users SET platform_role = 'ADMIN' WHERE id = $1`, [
      root.id,
    ]);
    admin = root.bearer;
    student = (await register()).bearer;
    const all = await t.get('/admin/categories', { bearer: admin });
    for (const row of all.body as unknown as { id: string; slug: string }[]) {
      categories.set(row.slug, row.id);
    }
  }, 30_000);
  afterEach(() => t.s3.state.failing.clear());
  afterAll(async () => {
    await t.stop();
  });

  it('the seed, run twice, leaves 7 categories and 27 hidden letters', async () => {
    expect([...categories.keys()]).toEqual([
      'abecedario',
      'numeros',
      'saludos',
      'lugares',
      'comida',
      'familia',
      'frases',
    ]);
    const letters = await t.get(
      '/admin/contents?type=LETTER&pageSize=100&status=DRAFT',
      { bearer: admin },
    );
    const { items, total } = letters.body as unknown as Page;
    expect(total).toBe(27);
    expect(items.map((item) => item.label).join('')).toBe(
      'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ',
    );
    expect(items[13]).toMatchObject({ slug: 'letra-n', videoUrl: null });
    expect(items[14]).toMatchObject({ slug: 'letra-enie' });
    expect((await search('type=LETTER')).total).toBe(0);
  });

  it('only the general administrator writes', async () => {
    const { body } = await create();
    const id = String(body.id);
    for (const [bearer, expected] of [
      [student, '403 FORBIDDEN'],
      [undefined, '401 UNAUTHORIZED'],
    ] as const) {
      const replies = [
        await t.get('/admin/categories', { bearer }),
        await t.post('/admin/categories', { bearer, body: {} }),
        await t.patch(`/admin/categories/${id}`, { bearer, body: {} }),
        await t.post('/admin/uploads', { bearer, body: {} }),
        await t.get('/admin/contents', { bearer }),
        await t.get(`/admin/contents/${id}`, { bearer }),
        await t.post('/admin/contents', { bearer, body: {} }),
        await t.patch(`/admin/contents/${id}`, { bearer, body: {} }),
        await t.post(`/admin/contents/${id}/publish`, { bearer }),
        await t.post(`/admin/contents/${id}/archive`, { bearer }),
      ];
      expect(new Set(replies.map(outcome))).toEqual(new Set([expected]));
    }
    for (const path of ['/levels', '/categories', '/contents']) {
      expect((await t.get(path)).status).toBe(401);
    }
  });

  describe('from draft to dictionary', () => {
    it('uploads, reviews, publishes, and the totals change on their own', async () => {
      const before = await levels();
      const video = mp4({ data: 'the video' });
      const label = `Buenos días ${randomUUID().slice(0, 4)}`;
      const created = await create({ label, videoKey: await upload(video) });
      expect(created.status).toBe(201);
      expect(created.headers.get('cache-control')).toBe('no-store');
      expect(created.text).not.toContain('videoKey');
      expect(created.body).toMatchObject({
        label,
        status: 'DRAFT',
        motion: 'STATIC',
        supportsCamera: false,
        levelCode: 'BASIC',
        category: { name: 'Saludos' },
        publishedAt: null,
      });
      const { id, slug } = created.body;
      expect(slug).toMatch(/^buenos-dias-/);
      const read = () => t.get(`/contents/${String(id)}`, { bearer: student });
      expect(outcome(await read())).toBe('404 NOT_FOUND');
      expect((await search(`search=${String(slug)}`)).total).toBe(0);
      expect(await levels()).toEqual(before);

      const reply = await act(id, 'publish', { reviewerName: ' Marta ' });
      expect(reply.body).toMatchObject({
        status: 'PUBLISHED',
        reviewerName: 'Marta',
      });
      const content = (await read()).body;
      expect(content).toEqual({
        id,
        slug,
        label,
        type: 'WORD',
        motion: 'STATIC',
        supportsCamera: false,
        levelCode: 'BASIC',
        category: { id: categories.get('saludos'), name: 'Saludos' },
        videoUrl: expect.stringContaining('X-Amz-Expires=3600') as string,
        thumbnailUrl: null,
        progress: { practiced: false, mastered: false },
      });
      const played = await fetch(String(content.videoUrl));
      expect(Buffer.from(await played.arrayBuffer()).equals(video)).toBe(true);
      const after = await levels();
      expect(after[0]?.totalContents).toBe(
        Number(before[0]?.totalContents) + 1,
      );

      await act(id, 'archive');
      expect((await read()).status).toBe(404);
      expect(await levels()).toEqual(before);
    });

    it('GET /levels does not invent what stage 7 will add', async () => {
      const all = await levels();
      expect(all.map((level) => level.code)).toEqual([
        'BASIC',
        'INTERMEDIATE',
        'ADVANCED',
      ]);
      expect(Object.keys(all[0] ?? {}).sort()).toEqual([
        'code',
        'id',
        'masteredContents',
        'masteredPercent',
        'name',
        'practicedContents',
        'totalContents',
      ]);
      expect(all[2]).toMatchObject({ totalContents: 0, masteredPercent: 0 });
    });

    it('marks as practiced once per person, and does not count attempts', async () => {
      const { id } = await published({
        categoryId: categories.get('familia'),
      });
      const practice = () =>
        t.post(`/contents/${String(id)}/practice`, { bearer: student });
      const replies = await Promise.all([practice(), practice(), practice()]);
      expect(replies.map((reply) => reply.status)).toEqual([204, 204, 204]);
      const rows = await t.query(
        `SELECT total_attempts, correct_attempts, mastered_at FROM user_content_progress WHERE content_id = $1`,
        [id],
      );
      expect(rows).toEqual([
        { total_attempts: 0, correct_attempts: 0, mastered_at: null },
      ]);
      const find = async (bearer: string | undefined) => {
        const reply = await t.get('/categories?level=INTERMEDIATE', { bearer });
        return (reply.body as unknown as Json[]).find(
          (item) => item.slug === 'familia',
        );
      };
      expect(await find(student)).toMatchObject({
        totalContents: 1,
        practicedContents: 1,
        masteredContents: 0,
      });
      // The progress is personal.
      expect(await find(admin)).toMatchObject({ practicedContents: 0 });
      const seen = await search(`categoryId=${categories.get('familia')}`);
      expect(seen.items[0]?.progress).toEqual({
        practiced: true,
        mastered: false,
      });
      const missing = await t.post(`/contents/${randomUUID()}/practice`, {
        bearer: student,
      });
      expect(missing.status).toBe(404);
    });
  });

  describe('searching', () => {
    it('ignores accents and capitals, filters and pages in order', async () => {
      const categoryId = categories.get('comida');
      for (const label of ['Piña', 'Ají', 'Aji_%']) {
        await published({
          categoryId,
          label,
          ...(label === 'Aji_%' ? { slug: 'otro-aji' } : {}),
        });
      }
      const labels = async (query: string) =>
        (await search(`categoryId=${categoryId}&${query}`)).items.map(
          (item) => item.label,
        );
      expect(await labels('')).toEqual(['Piña', 'Ají', 'Aji_%']);
      expect(await labels('search=PI%C3%91A')).toEqual(['Piña']);
      expect(await labels('search=aji')).toEqual(['Ají', 'Aji_%']);
      expect(await labels(`search=${encodeURIComponent('_%')}`)).toEqual([
        'Aji_%',
      ]);
      expect(await labels('level=INTERMEDIATE&type=WORD')).toHaveLength(3);
      expect(await labels('level=BASIC')).toEqual([]);
      expect(await labels('type=PHRASE')).toEqual([]);
      expect(await labels('page=2&pageSize=2')).toEqual(['Aji_%']);
      for (const query of [
        'level=X',
        'type=X',
        'categoryId=x',
        'status=DRAFT',
      ]) {
        const reply = await t.get(`/contents?${query}`, { bearer: student });
        expect(reply.status).toBe(400);
      }
    });
  });

  describe('files', () => {
    it('rejects what is not a video, whatever it claims', async () => {
      for (const body of [
        Buffer.from('<html>not a video</html>'),
        mp4({ track: 'soun' }),
        mp4().subarray(0, -3),
      ]) {
        const videoKey = await upload(body);
        const reply = await create({ videoKey });
        expect(reply.body).toMatchObject({ details: [{ field: 'videoKey' }] });
        expect(t.s3.versionsOf(videoKey)).toBe(0);
      }
      for (const [body, field] of [
        [
          { purpose: 'VIDEO', contentType: 'image/png', sizeBytes: 9 },
          'contentType',
        ],
        [
          { purpose: 'VIDEO', contentType: 'video/webm', sizeBytes: 9 },
          'contentType',
        ],
        [
          { purpose: 'VIDEO', contentType: 'video/mp4', sizeBytes: 10485761 },
          'sizeBytes',
        ],
        [
          {
            purpose: 'THUMBNAIL',
            contentType: 'image/png',
            sizeBytes: 2097153,
          },
          'sizeBytes',
        ],
        [
          { purpose: 'OTHER', contentType: 'video/mp4', sizeBytes: 9 },
          'purpose',
        ],
      ] as const) {
        const reply = await t.post('/admin/uploads', { bearer: admin, body });
        expect(reply.body).toMatchObject({ details: [{ field }] });
      }
    });

    it('a file belongs to one content, and replacing it deletes the previous one', async () => {
      const videoKey = await upload();
      const { body: owner } = await create({ videoKey });
      const other = await create({ videoKey });
      expect(other.body).toMatchObject({ details: [{ field: 'videoKey' }] });
      expect(t.s3.versionsOf(videoKey)).toBe(1);
      const thumbnailKey = await upload(
        IMAGES['image/webp'],
        'image/webp',
        'THUMBNAIL',
      );
      const edited = await patch(owner.id, {
        videoKey: await upload(),
        thumbnailKey,
      });
      expect(edited.body.thumbnailUrl).toContain('X-Amz-Expires=900');
      expect(t.s3.versionsOf(videoKey)).toBe(0);
    });

    it('answers 503 and saves nothing when the storage is down', async () => {
      const videoKey = await upload();
      t.s3.state.failing.add('HEAD');
      const slug = `caida-${randomUUID().slice(0, 8)}`;
      expect(outcome(await create({ videoKey, slug }))).toBe(
        '503 STORAGE_UNAVAILABLE',
      );
      expect(
        await t.query('SELECT 1 FROM contents WHERE slug = $1', [slug]),
      ).toEqual([]);
    });
  });

  describe('publishing rules', () => {
    it('without a video it is a 409; afterwards the slug and the type are fixed', async () => {
      const { body } = await create();
      expect(outcome(await act(body.id, 'publish'))).toBe(
        '409 CONTENT_WITHOUT_VIDEO',
      );
      const { id } = await published();
      for (const changes of [{ slug: 'otro-slug' }, { type: 'NUMBER' }]) {
        expect(outcome(await patch(id, changes))).toBe(
          '409 SLUG_AND_TYPE_FIXED',
        );
      }
      const changed = await patch(id, { videoKey: await upload() });
      expect(changed.body).toMatchObject({
        status: 'DRAFT',
        reviewerName: null,
      });
      expect(
        (await t.get(`/contents/${String(id)}`, { bearer: student })).status,
      ).toBe(404);
      const audit = await t.query<{ action: string }>(
        `SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY created_at`,
        [id],
      );
      expect(audit.map((row) => row.action)).toEqual([
        'content.created',
        'content.published',
        'content.returned_to_draft',
      ]);
    });

    it('a phrase needs published signs, and protects them', async () => {
      const [one, two] = [await published(), (await create()).body];
      const reply = await create({
        type: 'PHRASE',
        label: 'Mi frase',
        categoryId: categories.get('frases'),
        videoKey: await upload(),
        componentIds: [two.id, one.id],
      });
      expect(reply.status).toBe(201);
      const { id } = reply.body;
      const early = await act(id, 'publish');
      expect(early.body).toMatchObject({
        code: 'PHRASE_NOT_READY',
        details: { unpublished: [{ id: two.id }] },
      });
      await patch(two.id, { videoKey: await upload() });
      await act(two.id, 'publish');
      expect((await act(id, 'publish')).status).toBe(200);
      const read = await t.get(`/contents/${String(id)}`, { bearer: student });
      expect(read.body.components).toEqual([
        { position: 1, contentId: two.id, label: two.label },
        { position: 2, contentId: one.id, label: one.label },
      ]);

      for (const blocked of [
        await act(one.id, 'archive'),
        await patch(one.id, { videoKey: await upload() }),
      ]) {
        expect(blocked.status).toBe(409);
        expect(blocked.body).toMatchObject({
          code: 'CONTENT_IN_PUBLISHED_PHRASE',
          details: { phrases: [{ id, label: 'Mi frase' }] },
        });
      }
      expect((await act(id, 'archive')).status).toBe(204);
      expect((await act(one.id, 'archive')).status).toBe(204);
    });

    it('publishing a phrase while its sign is archived never leaves it incomplete', async () => {
      for (let round = 0; round < 5; round++) {
        const signs = [await published(), await published()];
        const { body } = await create({
          type: 'PHRASE',
          videoKey: await upload(),
          componentIds: signs.map((sign) => sign.id),
        });
        const replies = await Promise.all([
          act(body.id, 'publish'),
          act(signs[0]?.id, 'archive'),
        ]);
        expect(replies.filter(({ status }) => status === 409)).toHaveLength(1);
      }
    });

    it('two contents with the same slug at once: one wins', async () => {
      const label = `Igual ${randomUUID().slice(0, 8)}`;
      const replies = await Promise.all([create({ label }), create({ label })]);
      expect(replies.map(outcome).sort()).toEqual(['201', '409 SLUG_TAKEN']);
    });

    it.each([
      [{ label: ' ' }, 'label'],
      [{ slug: 'Con Espacios' }, 'slug'],
      [{ type: 'LETTER', label: 'LL' }, 'label'],
      [{ motion: 'FAST' }, 'motion'],
      [{ supportsCamera: 'yes' }, 'supportsCamera'],
      [{ componentIds: ['x'] }, 'componentIds'],
      [{ categoryId: randomUUID() }, 'categoryId'],
      [{ status: 'PUBLISHED' }, 'status'],
    ])('rejects %j', async (body, field) => {
      expect((await create(body)).body).toMatchObject({ details: [{ field }] });
    });
  });

  it('content:import loads a folder once, and leaves drafts', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'kinesia-import-'));
    try {
      const video = mp4({ data: 'imported' });
      await writeFile(join(folder, 'letra_enie.mp4'), video);
      await writeFile(join(folder, 'mi_mama.mp4'), mp4({ data: 'mom' }));
      await writeFile(join(folder, 'notas.txt'), 'not a video');
      const run = async (apply: boolean) => {
        const report = await t.app.get(ImportContentUseCase).execute({
          csv: 'archivo,texto,tipo,categoria,movimiento\nletra_enie.mp4,Ñ,LETRA,Abecedario,\nmi_mama.mp4,Mi mamá,PALABRA,Familia,DINAMICO',
          folder: new LocalVideoFolder(folder),
          apply,
        });
        expect(report.unusedFiles).toEqual([]);
        return report.rows.map((row) => row.outcome);
      };
      const count = async () =>
        (
          await t.query<{ n: number }>(
            'SELECT count(*)::int AS n FROM contents',
          )
        )[0]?.n;
      const before = await count();
      expect(await run(false)).toEqual(['add-video', 'create']);
      expect(await count()).toBe(before);
      expect(await run(true)).toEqual(['add-video', 'create']);
      expect(await run(true)).toEqual(['unchanged', 'unchanged']);
      expect(await count()).toBe(Number(before) + 1);
      const [row] = await t.query<{ status: string; video_key: string }>(
        `SELECT status, video_key FROM contents WHERE slug = 'letra-enie'`,
      );
      expect(row?.status).toBe('DRAFT');
      expect(t.s3.versionsOf(row?.video_key ?? '')).toBe(1);
    } finally {
      await rm(folder, { recursive: true });
    }
  });

  it('creates and edits categories', async () => {
    const add = (body: Json) =>
      t.post('/admin/categories', { bearer: admin, body });
    const created = await add({ levelCode: 'ADVANCED', name: 'Expresiones' });
    expect(created.body).toMatchObject({
      slug: 'expresiones',
      levelCode: 'ADVANCED',
      position: 2,
      draftCount: 0,
    });
    expect(
      outcome(await add({ levelCode: 'BASIC', name: 'EXPRESIONES' })),
    ).toBe('409 CATEGORY_TAKEN');
    const edit = (body: Json) =>
      t.patch(`/admin/categories/${String(created.body.id)}`, {
        bearer: admin,
        body,
      });
    expect(
      (await edit({ name: 'Modismos', description: 'X' })).body,
    ).toMatchObject({
      slug: 'expresiones',
      name: 'Modismos',
      description: 'X',
    });
    expect((await edit({ description: null })).body.description).toBeNull();
    for (const body of [{ name: null }, { position: 0 }, { slug: 'x' }]) {
      expect((await edit(body)).status).toBe(400);
    }
  });
});
