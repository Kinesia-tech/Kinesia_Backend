import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentStatus } from '../../src/modules/content/domain/content.js';
import { StorageUnavailableError } from '../../src/shared/domain/file-storage.port.js';
import { MAX_VIDEO_BYTES } from '../../src/shared/domain/video.js';
import { createContentFakes } from '../support/content-fakes.js';
import { mp4 } from '../support/videos.js';

const HEADER = 'archivo,texto,tipo,categoria,movimiento';

describe('importing contents', () => {
  let t: ReturnType<typeof createContentFakes>;
  let videos: Map<string, Buffer>;

  const run = async (apply: boolean, ...lines: string[]) => {
    const report = await t.importer.execute({
      csv: [HEADER, ...lines].join('\n'),
      apply,
      folder: {
        list: () => Promise.resolve([...videos.keys()]),
        sizeOf: (name) => Promise.resolve(videos.get(name)!.length),
        read: (name) => Promise.resolve(videos.get(name)!),
      },
    });
    return report;
  };
  const outcomes = async (apply: boolean, ...lines: string[]) =>
    (await run(apply, ...lines)).rows.map((row) => row.outcome);
  const messages = async (...lines: string[]) =>
    (await run(true, ...lines)).rows.map((row) => row.message ?? '');
  const bySlug = (slug: string) =>
    t.db.contents.find((row) => row.slug === slug)!;
  const snapshot = () => JSON.stringify([t.db, [...t.files.keys()]]);

  const LETTER = 'letra_enie.mp4,Ñ,LETRA,Abecedario,DINAMICO';
  const WORD = 'buenos_dias.mp4,Buenos días,PALABRA,Saludos,';

  beforeEach(async () => {
    t = createContentFakes();
    await t.load.execute();
    videos = new Map([
      ['letra_enie.mp4', mp4({ data: 'enie' })],
      ['buenos_dias.mp4', mp4({ data: 'dias' })],
    ]);
  });

  it('the test mode says what it would do and changes nothing', async () => {
    const before = snapshot();
    const { applied, rows, unusedFiles } = await run(false, LETTER);
    expect(applied).toBe(false);
    expect(rows).toEqual([
      {
        line: 2,
        file: 'letra_enie.mp4',
        slug: 'letra-enie',
        outcome: 'add-video',
        message: null,
        warnings: [],
      },
    ]);
    expect(unusedFiles).toEqual(['buenos_dias.mp4']);
    expect(await outcomes(false, WORD)).toEqual(['create']);
    expect(snapshot()).toBe(before);
  });

  it('fills the letters of the seed and creates the rest, all as drafts', async () => {
    expect(await outcomes(true, LETTER, WORD)).toEqual(['add-video', 'create']);
    expect(t.db.contents).toHaveLength(28);
    expect(bySlug('letra-enie')).toMatchObject({
      status: 'DRAFT',
      motion: 'DYNAMIC',
    });
    expect(bySlug('buenos-dias')).toMatchObject({
      label: 'Buenos días',
      status: 'DRAFT',
      motion: 'STATIC',
      supportsCamera: false,
    });
    expect(t.files.size).toBe(2);
    expect(t.db.audit.every((entry) => entry.actorUserId === null)).toBe(true);
  });

  it('can be repeated without duplicating or touching anything', async () => {
    await run(true, LETTER, WORD);
    const before = snapshot();
    expect(await outcomes(true, LETTER, WORD)).toEqual([
      'unchanged',
      'unchanged',
    ]);
    expect(snapshot()).toBe(before);
    // Also after an administrator changed the slug.
    bySlug('buenos-dias').slug = 'saludo-manana';
    expect(await outcomes(true, WORD)).toEqual(['unchanged']);
    expect(t.db.contents).toHaveLength(28);
  });

  it('updates a draft whose video or motion changed', async () => {
    await run(true, WORD);
    const first = bySlug('buenos-dias').videoKey!;
    expect(await outcomes(true, `${WORD}DINAMICO`)).toEqual(['change-motion']);
    // An empty cell does not undo what someone decided.
    expect(await outcomes(true, WORD)).toEqual(['unchanged']);
    expect(bySlug('buenos-dias').motion).toBe('DYNAMIC');
    // The same size, other content.
    videos.set('buenos_dias.mp4', mp4({ data: 'DIAS' }));
    expect(await outcomes(true, WORD)).toEqual(['replace-video']);
    expect(t.files.has(first)).toBe(false);
    videos.set('buenos_dias.mp4', mp4({ data: 'more days' }));
    expect(await outcomes(true, WORD)).toEqual(['replace-video']);
    expect(t.files.size).toBe(1);
  });

  it('never touches what is published or archived', async () => {
    await run(true, WORD);
    videos.set('buenos_dias.mp4', mp4({ data: 'new' }));
    for (const status of [ContentStatus.Published, ContentStatus.Archived]) {
      bySlug('buenos-dias').status = status;
      const before = snapshot();
      expect(await outcomes(true, `${WORD}DINAMICO`)).toEqual(['skipped']);
      expect(snapshot()).toBe(before);
    }
  });

  it('reports each bad row and goes on with the others', async () => {
    videos.set('texto.mp4', Buffer.from('not a video'));
    videos.set('grande.mp4', mp4({ bytes: MAX_VIDEO_BYTES }));
    videos.set('otro.mp4', mp4({ data: 'otro' }));
    const found = await messages(
      'texto.mp4,Uno,PALABRA,Saludos,',
      'grande.mp4,Dos,PALABRA,Saludos,',
      'falta.mp4,Tres,PALABRA,Saludos,',
      '../otro.mp4,Cuatro,PALABRA,Saludos,',
      'otro.mp4,Cinco,PALABRA,Colores,',
      WORD,
      'BUENOS_DIAS.mp4,Buenas,PALABRA,Saludos,',
      'letra_enie.mp4,BUENOS DÍAS,PALABRA,Saludos,',
      'a.mp4,LL,LETRA,Abecedario,',
      'b.mp4,¿?,PALABRA,Saludos,',
      'c.mp4,Hola,VERBO,Saludos,',
    );
    expect(found).toEqual([
      expect.stringContaining('no es un video MP4'),
      expect.stringContaining('más de 10 MB'),
      expect.stringContaining('no está en la carpeta'),
      expect.stringContaining('no está en la carpeta'),
      expect.stringContaining('"Colores" no existe'),
      '',
      'Repite el archivo de la fila 7.',
      'Repite el texto de la fila 7.',
      expect.stringContaining('un solo carácter'),
      expect.stringContaining('al menos una letra'),
      expect.stringContaining('el tipo debe ser'),
    ]);
    expect(t.db.contents).toHaveLength(28);
    expect(t.files.size).toBe(1);
  });

  it('does not put a video in another sign with the same slug', async () => {
    videos.set('papa.mp4', mp4({ data: 'food' }));
    videos.set('papa2.mp4', mp4({ data: 'father' }));
    await run(true, 'papa.mp4,Papa,PALABRA,Comida,');
    const [message] = await messages('papa2.mp4,Papá,PALABRA,Familia,');
    expect(message).toContain('"papa" ya es de "Papa"');
    const [moved] = await messages('papa.mp4,Papa,PALABRA,Familia,');
    expect(moved).toBe('Ya existe en otra categoría.');
  });

  it('warns about heavy videos and phrases without signs', async () => {
    videos.set('frase.mp4', mp4({ bytes: 2 * 1024 * 1024 }));
    const { rows } = await run(false, 'frase.mp4,Mi casa,FRASE,Frases,');
    expect(rows[0]?.warnings).toEqual([
      expect.stringContaining('1,5 MB'),
      expect.stringContaining('orden de la LSC'),
    ]);
  });

  it('leaves no file behind when a content cannot be saved', async () => {
    vi.spyOn(t.contents, 'create').mockRejectedValueOnce(
      new StorageUnavailableError(),
    );
    const { rows } = await run(true, WORD);
    expect(rows[0]).toMatchObject({
      outcome: 'error',
      message: expect.stringContaining('archivos') as string,
    });
    expect(t.files.size).toBe(0);
    // An unexpected failure is not hidden as a problem of the row.
    vi.spyOn(t.contents, 'create').mockRejectedValueOnce(new Error('down'));
    await expect(run(true, WORD)).rejects.toThrow('down');
    expect(t.files.size).toBe(0);
  });

  it('shows the reason of a rejected field', async () => {
    vi.spyOn(t.storage, 'stat').mockResolvedValueOnce(null);
    expect(await messages(WORD)).toEqual(['El video no se terminó de subir.']);
  });
});
