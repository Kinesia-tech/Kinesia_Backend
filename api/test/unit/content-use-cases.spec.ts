import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ContentInput } from '../../src/modules/content/application/content-administration.service.js';
import { LevelCode } from '../../src/modules/content/domain/catalog.js';
import {
  type Content,
  ContentMotion,
  ContentStatus,
  ContentType,
} from '../../src/modules/content/domain/content.js';
import { MAX_VIDEO_BYTES } from '../../src/shared/domain/video.js';
import { createContentFakes } from '../support/content-fakes.js';
import { IMAGES } from '../support/images.js';
import { mp4 } from '../support/videos.js';

const ADMIN = 'administrator';
const code = (value: string) =>
  expect.objectContaining({ code: value }) as Error;
const field = (name: string) =>
  expect.objectContaining({
    code: 'VALIDATION_ERROR',
    details: [expect.objectContaining({ field: name })],
  }) as Error;

describe('content use cases', () => {
  let t: ReturnType<typeof createContentFakes>;

  const category = (slug = 'saludos') =>
    t.db.categories.find((row) => row.slug === slug)!.id;
  const bySlug = (slug: string) =>
    t.db.contents.find((row) => row.slug === slug)!;
  const upload = async (body: Buffer = mp4(), contentType = 'video/mp4') => {
    const { key } = await t.contentFiles.startUpload('VIDEO', {
      contentType: 'video/mp4',
      sizeBytes: 10,
    });
    t.files.set(key, { body, contentType });
    return key;
  };
  const create = (input: Partial<ContentInput> = {}) =>
    t.administration.create(ADMIN, {
      categoryId: category(),
      label: 'Hola',
      type: ContentType.Word,
      ...input,
    });
  const update = (
    content: Pick<Content, 'id'>,
    changes: Parameters<typeof t.administration.update>[2],
  ) => t.administration.update(ADMIN, content.id, changes);
  const publish = (content: Pick<Content, 'id'>, reviewer?: string) =>
    t.administration.publish(ADMIN, content.id, reviewer ?? null);
  const published = async (label: string) =>
    publish(await create({ label, videoKey: await upload() }));
  const phrase = async (label: string, ...signs: Content[]) =>
    create({
      label,
      type: ContentType.Phrase,
      videoKey: await upload(),
      componentIds: signs.map((sign) => sign.id),
    });

  beforeEach(async () => {
    t = createContentFakes();
    await t.load.execute();
  });

  describe('catalog seed', () => {
    it('creates the base categories and the alphabet, as drafts without video', async () => {
      expect(t.db.levels.map((level) => level.code)).toEqual([
        'BASIC',
        'INTERMEDIATE',
        'ADVANCED',
      ]);
      expect(t.db.categories.map((row) => row.name)).toEqual([
        'Abecedario',
        'Números',
        'Saludos',
        'Lugares',
        'Comida',
        'Familia',
        'Frases',
      ]);
      expect(t.db.contents).toHaveLength(27);
      expect(t.db.contents.map((row) => row.label).join('')).toBe(
        'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ',
      );
      expect(
        t.db.contents.every(
          (row) =>
            row.status === ContentStatus.Draft &&
            row.motion === ContentMotion.Static &&
            !row.supportsCamera &&
            row.videoKey === null,
        ),
      ).toBe(true);
      expect(bySlug('letra-n').id).not.toBe(bySlug('letra-enie').id);
    });

    it('running again changes nothing that an administrator edited', async () => {
      await update(bySlug('letra-j'), { motion: ContentMotion.Dynamic });
      await t.catalog.updateCategory(ADMIN, category('abecedario'), {
        name: 'Alfabeto',
      });
      expect(await t.load.execute()).toEqual({ categories: 0, letters: 0 });
      expect(bySlug('letra-j').motion).toBe('DYNAMIC');
      expect(t.db.categories[0]?.name).toBe('Alfabeto');
    });
  });

  describe('categories', () => {
    it('keeps the slug whatever the new name, and audits real changes', async () => {
      const created = await t.catalog.createCategory(ADMIN, {
        levelCode: LevelCode.Basic,
        name: 'Colores',
      });
      expect(created).toMatchObject({ slug: 'colores', position: 4 });
      const total = t.db.audit.length;
      await t.catalog.updateCategory(ADMIN, created.id, { name: 'Colores' });
      expect(t.db.audit).toHaveLength(total);
      const changed = await t.catalog.updateCategory(ADMIN, created.id, {
        name: 'Los colores',
        levelCode: LevelCode.Advanced,
      });
      expect(changed).toMatchObject({
        slug: 'colores',
        name: 'Los colores',
        levelCode: 'ADVANCED',
      });
      expect(t.db.audit.at(-1)?.metadata).toEqual({
        fields: ['levelId', 'name'],
      });
    });

    it('rejects repeated or empty names, and what does not exist', async () => {
      const add = (name: string) =>
        t.catalog.createCategory(ADMIN, { levelCode: LevelCode.Basic, name });
      await expect(add('SALUDOS')).rejects.toEqual(code('CATEGORY_TAKEN'));
      await expect(add('¿?')).rejects.toEqual(field('name'));
      await expect(
        t.catalog.updateCategory(ADMIN, randomUUID(), { name: 'X' }),
      ).rejects.toEqual(code('NOT_FOUND'));
      t.db.levels.length = 0;
      await expect(add('Otra')).rejects.toEqual(code('CATALOG_NOT_LOADED'));
    });

    it('rounds the percentage down', async () => {
      const [level] = await t.catalog.listLevels('user');
      expect(level?.masteredPercent).toBe(71);
      expect(await t.catalog.listCategories('user', undefined)).toEqual([]);
    });
  });

  describe('files', () => {
    it('signs only what each purpose accepts', async () => {
      const start = (
        purpose: 'VIDEO' | 'THUMBNAIL',
        contentType: string,
        sizeBytes = 10,
      ) => t.contentFiles.startUpload(purpose, { contentType, sizeBytes });
      expect((await start('VIDEO', 'video/mp4')).key).toMatch(
        /^contents\/videos\/[0-9a-f-]{36}\.mp4$/,
      );
      expect((await start('THUMBNAIL', 'image/webp')).key).toMatch(
        /^contents\/thumbnails\/[0-9a-f-]{36}\.webp$/,
      );
      await expect(start('VIDEO', 'image/png')).rejects.toEqual(
        field('contentType'),
      );
      await expect(start('THUMBNAIL', 'video/mp4')).rejects.toEqual(
        field('contentType'),
      );
      await expect(
        start('VIDEO', 'video/mp4', MAX_VIDEO_BYTES + 1),
      ).rejects.toEqual(field('sizeBytes'));
      await expect(
        start('THUMBNAIL', 'image/png', 3 * 1024 * 1024),
      ).rejects.toEqual(field('sizeBytes'));
    });

    it.each([
      ['text with the type of a video', Buffer.from('<html>'), 'video/mp4'],
      ['a video with another type', mp4(), 'application/octet-stream'],
      ['an image', IMAGES['image/png'], 'video/mp4'],
      ['a huge video', mp4({ bytes: MAX_VIDEO_BYTES }), 'video/mp4'],
    ])('rejects and deletes %s', async (_name, body, contentType) => {
      const videoKey = await upload(body, contentType);
      await expect(create({ videoKey })).rejects.toEqual(field('videoKey'));
      expect(t.files.has(videoKey)).toBe(false);
      expect(bySlug('hola')).toBeUndefined();
    });

    it('rejects keys from other places without deleting them', async () => {
      const key = `avatars/${randomUUID()}/${randomUUID()}.mp4`;
      t.files.set(key, { body: mp4(), contentType: 'video/mp4' });
      await expect(create({ videoKey: key })).rejects.toEqual(
        field('videoKey'),
      );
      expect(t.files.has(key)).toBe(true);
      await expect(create({ thumbnailKey: await upload() })).rejects.toEqual(
        field('thumbnailKey'),
      );
      await expect(
        create({ videoKey: `contents/videos/${randomUUID()}.mp4` }),
      ).rejects.toEqual(field('videoKey'));
    });
  });

  describe('create and edit', () => {
    it('is always a draft, still and without camera unless told otherwise', async () => {
      const content = await create({ label: ' Buenos días ' });
      expect(content).toMatchObject({
        slug: 'buenos-dias',
        label: 'Buenos días',
        status: 'DRAFT',
        motion: 'STATIC',
        supportsCamera: false,
        position: 1,
      });
      expect(t.db.audit.at(-1)).toMatchObject({
        action: 'content.created',
        actorUserId: ADMIN,
      });
      expect(await create({ label: 'Papá', slug: 'padre' })).toMatchObject({
        slug: 'padre',
        position: 2,
      });
    });

    it('rejects repeated slugs, unknown categories and texts without slug', async () => {
      await create({ label: 'Papa' });
      await expect(create({ label: 'Papá' })).rejects.toEqual(
        code('SLUG_TAKEN'),
      );
      await expect(create({ categoryId: randomUUID() })).rejects.toEqual(
        field('categoryId'),
      );
      await expect(create({ label: '¿?' })).rejects.toEqual(field('label'));
      for (const label of ['LL', '5', 'Á']) {
        await expect(
          create({ label, type: ContentType.Letter }),
        ).rejects.toEqual(field('label'));
      }
    });

    it('writes letters in capitals', async () => {
      t.db.contents.length = 0;
      const letter = await create({ label: 'ñ', type: ContentType.Letter });
      expect(letter).toMatchObject({ label: 'Ñ', slug: 'letra-enie' });
      expect((await update(letter, { label: 'n' })).label).toBe('N');
    });

    it('changes only what is different', async () => {
      const content = await create();
      const total = t.db.audit.length;
      await update(content, { label: 'Hola', motion: ContentMotion.Static });
      expect(t.db.audit).toHaveLength(total);
      await update(content, {
        slug: 'saludo',
        categoryId: category('familia'),
      });
      expect(t.db.audit.at(-1)?.metadata).toEqual({
        fields: ['categoryId', 'slug'],
      });
      await expect(
        update(content, { categoryId: randomUUID() }),
      ).rejects.toEqual(field('categoryId'));
      await expect(update({ id: randomUUID() }, {})).rejects.toEqual(
        code('NOT_FOUND'),
      );
    });

    it('deletes the replaced files, and keeps the ones in use', async () => {
      const first = await upload();
      const content = await create({ videoKey: first });
      await update(content, { videoKey: first });
      expect(t.files.has(first)).toBe(true);
      const second = await upload();
      await update(content, { videoKey: second });
      expect([t.files.has(first), t.files.has(second)]).toEqual([false, true]);
      await update(content, { videoKey: null });
      expect(t.files.size).toBe(0);
    });
  });

  describe('publish', () => {
    it('needs a video, and fixes the slug and the type for good', async () => {
      const content = await create();
      await expect(publish(content)).rejects.toEqual(
        code('CONTENT_WITHOUT_VIDEO'),
      );
      await update(content, { videoKey: await upload() });
      expect(await publish(content, 'Marta')).toMatchObject({
        status: 'PUBLISHED',
        reviewerName: 'Marta',
        publishedBy: ADMIN,
      });
      const total = t.db.audit.length;
      await publish(content, 'Otra');
      expect(t.db.audit).toHaveLength(total);
      await update(content, { slug: 'hola', type: ContentType.Word });
      const fixed = [{ slug: 'otro' }, { type: ContentType.Number }];
      for (const changes of fixed) {
        await expect(update(content, changes)).rejects.toEqual(
          code('SLUG_AND_TYPE_FIXED'),
        );
      }
      // Also after going back to draft.
      await update(content, { videoKey: await upload() });
      for (const changes of fixed) {
        await expect(update(content, changes)).rejects.toEqual(
          code('SLUG_AND_TYPE_FIXED'),
        );
      }
      await expect(publish({ id: randomUUID() })).rejects.toEqual(
        code('NOT_FOUND'),
      );
    });

    it('a new video sends it back to draft, without its reviewer', async () => {
      const content = await create({ videoKey: await upload() });
      await publish(content, 'Marta');
      const thumbnail = await t.contentFiles.startUpload('THUMBNAIL', {
        contentType: 'image/png',
        sizeBytes: 10,
      });
      t.files.set(thumbnail.key, {
        body: IMAGES['image/png'],
        contentType: 'image/png',
      });
      const edited = await update(content, {
        thumbnailKey: thumbnail.key,
        label: '¡Hola!',
      });
      expect(edited.status).toBe('PUBLISHED');
      const changed = await update(content, { videoKey: await upload() });
      expect(changed).toMatchObject({ status: 'DRAFT', reviewerName: null });
      expect(t.db.audit.at(-1)?.action).toBe('content.returned_to_draft');
      expect((await publish(content, 'Luis')).reviewerName).toBe('Luis');
    });

    it('archives, and publishing again brings it back', async () => {
      const content = await published('Hola');
      const archive = (id = content.id) => t.administration.archive(ADMIN, id);
      await archive();
      const total = t.db.audit.length;
      await archive();
      expect(t.db.audit).toHaveLength(total);
      expect(bySlug('hola').status).toBe('ARCHIVED');
      expect((await publish(content)).status).toBe('PUBLISHED');
      await expect(archive(randomUUID())).rejects.toEqual(code('NOT_FOUND'));
    });
  });

  describe('phrases', () => {
    it('publishes only with at least two published signs', async () => {
      const [mom, well] = [await published('Mamá'), await create()];
      const content = await phrase('Mamá bien', mom, well);
      await expect(publish(content)).rejects.toEqual(
        expect.objectContaining({
          code: 'PHRASE_NOT_READY',
          details: {
            unpublished: [{ id: well.id, slug: 'hola', label: 'Hola' }],
          },
        }),
      );
      await update(content, { componentIds: [mom.id] });
      await expect(publish(content)).rejects.toEqual(code('PHRASE_NOT_READY'));
      await update(well, { videoKey: await upload() });
      await publish(well);
      // The order is that of the LSC, and a sign can be repeated.
      await update(content, { componentIds: [well.id, mom.id, well.id] });
      expect((await publish(content)).status).toBe('PUBLISHED');
      const view = await t.dictionary.getPublished('user', content.id);
      expect(view.components.map((item) => item.label)).toEqual([
        'Hola',
        'Mamá',
        'Hola',
      ]);
      await expect(update(content, { componentIds: [mom.id] })).rejects.toEqual(
        code('PHRASE_NOT_READY'),
      );
    });

    it('protects the signs of a published phrase, and says which phrases', async () => {
      const [one, two] = [await published('Uno'), await published('Dos')];
      const content = await phrase('Uno dos', one, two);
      await publish(content);
      const blocked = expect.objectContaining({
        code: 'CONTENT_IN_PUBLISHED_PHRASE',
        message: expect.stringContaining('Uno dos') as string,
        details: {
          phrases: [{ id: content.id, slug: 'uno-dos', label: 'Uno dos' }],
        },
      }) as Error;
      await expect(t.administration.archive(ADMIN, one.id)).rejects.toEqual(
        blocked,
      );
      const videoKey = await upload();
      await expect(update(one, { videoKey })).rejects.toEqual(blocked);
      expect(bySlug('uno').status).toBe('PUBLISHED');
      // Changes that need no review are fine.
      await update(one, { label: 'Uno (1)' });
      await t.administration.archive(ADMIN, content.id);
      await update(one, { videoKey });
      await t.administration.archive(ADMIN, two.id);
    });

    it('is made of signs, not of phrases or itself', async () => {
      const sign = await create();
      const content = await phrase('Frase', sign);
      for (const componentIds of [
        [content.id],
        [randomUUID()],
        Array<string>(21).fill(sign.id),
      ]) {
        await expect(update(content, { componentIds })).rejects.toEqual(
          field('componentIds'),
        );
      }
      await expect(
        update(sign, { componentIds: [content.id] }),
      ).rejects.toEqual(field('componentIds'));
      await expect(update(sign, { type: ContentType.Phrase })).rejects.toEqual(
        field('type'),
      );
      const total = t.db.audit.length;
      await update(content, { componentIds: [sign.id] });
      expect(t.db.audit).toHaveLength(total);
      await update(content, { type: ContentType.Word });
      expect(t.db.components.get(content.id)).toEqual([]);
    });
  });

  describe('dictionary', () => {
    it('shows only what is published, with links that expire', async () => {
      const draft = await create({ videoKey: await upload() });
      const page = { page: 1, pageSize: 20 };
      const search = () => t.dictionary.searchPublished('user', {}, page);
      expect((await search()).total).toBe(0);
      for (const action of [
        () => t.dictionary.getPublished('user', draft.id),
        () => t.dictionary.markPracticed('user', draft.id),
        () => t.dictionary.getAny(randomUUID()),
      ]) {
        await expect(action()).rejects.toEqual(code('NOT_FOUND'));
      }
      expect((await t.dictionary.searchAll({}, page)).total).toBe(28);
      await publish(draft);
      await t.dictionary.markPracticed('user', draft.id);
      const [view] = (await search()).items;
      expect(view).toMatchObject({
        videoUrl: `https://get/${draft.videoKey}?ttl=3600`,
        thumbnailUrl: null,
        progress: { practiced: true, mastered: false },
      });
      expect(view).not.toHaveProperty('videoKey');
    });
  });

  it('finds the published contents whose files are gone', async () => {
    const one = await published('Uno');
    await published('Dos');
    await create({ label: 'Borrador', videoKey: await upload() });
    expect(await t.check.execute()).toEqual({ checked: 2, missing: [] });
    t.files.delete(one.videoKey!);
    bySlug('dos').thumbnailKey = 'gone';
    expect(await t.check.execute()).toEqual({
      checked: 2,
      missing: [
        { slug: 'uno', file: 'video' },
        { slug: 'dos', file: 'thumbnail' },
      ],
    });
  });
});
