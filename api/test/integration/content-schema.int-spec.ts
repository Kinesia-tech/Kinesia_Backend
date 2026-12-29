import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectToMigratedDatabase, disconnect } from './test-database.js';

/** What the database refuses even if the code is wrong. */
describe('content schema', () => {
  let db: DataSource;
  let categoryId: string;
  let n = 0;

  const insert = async (
    table: string,
    values: Record<string, unknown>,
    returning = 'id',
  ): Promise<string> => {
    const names = Object.keys(values);
    const rows: Record<string, string>[] = await db.query(
      `INSERT INTO ${table} (${names.join(', ')})
       VALUES (${names.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING ${returning}`,
      Object.values(values),
    );
    return rows[0]?.[returning] ?? '';
  };
  const content = (values: Record<string, unknown> = {}) =>
    insert('contents', {
      category_id: categoryId,
      slug: `sena-${++n}`,
      label: 'Seña',
      type: 'WORD',
      position: 1,
      ...values,
    });

  beforeAll(async () => {
    db = await connectToMigratedDatabase();
    const levelId = await insert('levels', {
      code: 'BASIC',
      name: 'Básico',
      position: 1,
    });
    categoryId = await insert('categories', {
      level_id: levelId,
      slug: 'saludos',
      name: 'Saludos',
      position: 1,
    });
  });
  afterAll(async () => {
    await disconnect(db);
  });

  it.each([
    [{ slug: 'Buenos-dias' }, 'CHK_contents_slug'],
    [{ slug: 'buenos--dias' }, 'CHK_contents_slug'],
    [{ slug: 'niño' }, 'CHK_contents_slug'],
    [{ position: 0 }, 'CHK_contents_position'],
    [{ status: 'PUBLISHED', published_at: 'now' }, 'CHK_contents_published'],
    [{ status: 'PUBLISHED', video_key: 'v' }, 'CHK_contents_published'],
  ])('rejects %j', async (values, constraint) => {
    await expect(content(values)).rejects.toThrow(constraint);
  });

  it('never shares a slug or a file', async () => {
    const values = { slug: 'hola', video_key: 'v1', thumbnail_key: 't1' };
    await content(values);
    for (const [name, constraint] of [
      ['slug', 'UQ_contents_slug'],
      ['video_key', 'UQ_contents_video_key'],
      ['thumbnail_key', 'UQ_contents_thumbnail_key'],
    ] as const) {
      await expect(content({ [name]: values[name] })).rejects.toThrow(
        constraint,
      );
    }
    // Any number of drafts without a video.
    await content();
    await content();
  });

  it('a phrase does not contain itself, and a sign can be repeated', async () => {
    const phrase = await content({ type: 'PHRASE' });
    const sign = await content();
    const link = (componentId: string, position: number) =>
      insert(
        'content_components',
        { phrase_id: phrase, component_id: componentId, position },
        'phrase_id',
      );
    await link(sign, 1);
    await link(sign, 2);
    await expect(link(sign, 2)).rejects.toThrow('PK_content_components');
    await expect(link(sign, 0)).rejects.toThrow(
      'CHK_content_components_position',
    );
    await expect(link(phrase, 3)).rejects.toThrow(
      'CHK_content_components_not_itself',
    );
    await expect(
      db.query('DELETE FROM contents WHERE id = $1', [sign]),
    ).rejects.toThrow('FK_content_components_component_id');
  });

  it('checks levels, categories and attempts', async () => {
    await expect(
      insert('levels', {
        code: 'ADVANCED',
        name: 'X',
        position: 3,
        unlock_threshold: 101,
      }),
    ).rejects.toThrow('CHK_levels_unlock_threshold');
    await expect(
      insert('levels', { code: 'ADVANCED', name: 'X', position: 1 }),
    ).rejects.toThrow('UQ_levels_position');
    const userId = await insert('users', {
      user_code: 'KIN-AAAAAA',
      first_name: 'Ana',
      email: 'ana@example.com',
    });
    const contentId = await content();
    const progress = (total: number, correct: number) =>
      insert('user_content_progress', {
        user_id: userId,
        content_id: contentId,
        total_attempts: total,
        correct_attempts: correct,
      });
    await expect(progress(1, 2)).rejects.toThrow(
      'CHK_user_content_progress_attempts',
    );
    await expect(progress(1, -1)).rejects.toThrow(
      'CHK_user_content_progress_attempts',
    );
    await progress(2, 2);
    await expect(progress(0, 0)).rejects.toThrow(
      'UQ_user_content_progress_user_id_content_id',
    );
  });
});
