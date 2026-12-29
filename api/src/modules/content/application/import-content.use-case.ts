import { DomainError } from '../../../shared/domain/domain-error.js';
import type { FileStorage } from '../../../shared/domain/file-storage.port.js';
import {
  isMp4Video,
  MAX_VIDEO_BYTES,
  RECOMMENDED_VIDEO_BYTES,
} from '../../../shared/domain/video.js';
import type { CatalogRepository } from '../domain/catalog.repository.js';
import { type Content, ContentStatus, ContentType } from '../domain/content.js';
import { type CsvRow, parseContentCsv } from '../domain/content-csv.js';
import type { ContentRepository } from '../domain/content.repository.js';
import { contentSlug, isLetter, slugify } from '../domain/slug.js';
import type { VideoFolder } from '../domain/video-folder.port.js';
import type { ContentAdministrationService } from './content-administration.service.js';
import type { ContentFilesService } from './content-files.service.js';

export type ImportOutcome =
  | 'create'
  | 'add-video'
  | 'replace-video'
  | 'change-motion'
  | 'unchanged'
  | 'skipped'
  | 'error';

export interface ImportedRow {
  line: number;
  file: string;
  slug: string;
  outcome: ImportOutcome;
  /** Why it was skipped or failed. */
  message: string | null;
  warnings: string[];
}

export interface ImportReport {
  applied: boolean;
  rows: ImportedRow[];
  /** Videos in the folder that no row names. */
  unusedFiles: string[];
}

/** An expected problem with one row. The others go on. */
class RowError extends Error {}

const same = (a: string, b: string) =>
  a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();

/**
 * Loads a folder of videos described by a CSV. Everything stays as a draft, and what is published or
 * archived is never touched. Running it again changes nothing that is already there.
 */
export class ImportContentUseCase {
  constructor(
    private readonly contents: ContentRepository,
    private readonly catalog: CatalogRepository,
    private readonly files: ContentFilesService,
    private readonly administration: ContentAdministrationService,
    private readonly storage: FileStorage,
  ) {}

  async execute(input: {
    csv: string;
    folder: VideoFolder;
    /** False only tells what it would do. */
    apply: boolean;
  }): Promise<ImportReport> {
    const { rows, errors } = parseContentCsv(input.csv);
    const names = await input.folder.list();
    const report: ImportedRow[] = errors.map(({ line, message }) => ({
      line,
      file: '',
      slug: '',
      outcome: 'error',
      message,
      warnings: [],
    }));
    const seen = {
      files: new Map<string, number>(),
      slugs: new Map<string, number>(),
    };
    for (const row of rows) {
      const result: ImportedRow = {
        line: row.line,
        file: row.file,
        slug: contentSlug(row.type, row.label),
        outcome: 'error',
        message: null,
        warnings: [],
      };
      report.push(result);
      try {
        this.assertNotRepeated(
          seen.files,
          row.file.toLowerCase(),
          row,
          'archivo',
        );
        this.assertNotRepeated(seen.slugs, result.slug, row, 'texto');
        await this.importRow(row, result, names, input.folder, input.apply);
      } catch (error) {
        // Anything else is a bug or a lost connection, and stops everything.
        if (!(error instanceof RowError) && !(error instanceof DomainError)) {
          throw error;
        }
        result.outcome = 'error';
        result.message = messageOf(error);
      }
    }
    const used = rows.map((row) => row.file);
    return {
      applied: input.apply,
      rows: report.sort((a, b) => a.line - b.line),
      unusedFiles: names.filter(
        (name) => !used.some((file) => same(file, name)),
      ),
    };
  }

  private async importRow(
    row: CsvRow,
    result: ImportedRow,
    names: string[],
    folder: VideoFolder,
    apply: boolean,
  ): Promise<void> {
    if (row.type === ContentType.Letter && !isLetter(row.label)) {
      throw new RowError('Una letra es un solo carácter, sin tilde.');
    }
    if (!result.slug) {
      throw new RowError('El texto necesita al menos una letra o un número.');
    }
    const category = await this.catalog.findCategoryBySlug(
      slugify(row.category),
    );
    if (!category) {
      throw new RowError(
        `La categoría "${row.category}" no existe. Créala primero.`,
      );
    }
    const video = await this.readVideo(row, names, folder, result);
    const content = await this.findExisting(row, result.slug, category.id);

    if (!content) {
      result.outcome = 'create';
      if (row.type === ContentType.Phrase) {
        result.warnings.push(
          'faltará indicar sus señas, en el orden de la LSC',
        );
      }
      if (apply) {
        await this.withVideo(video, (videoKey) =>
          this.administration.create(null, {
            categoryId: category.id,
            label: row.label,
            type: row.type,
            motion: row.motion ?? undefined,
            videoKey,
          }),
        );
      }
      return;
    }

    result.slug = content.slug;
    if (content.status !== ContentStatus.Draft) {
      result.outcome = 'skipped';
      result.message =
        content.status === ContentStatus.Published
          ? 'ya está publicado; para cambiarlo usa la administración'
          : 'está archivado; para cambiarlo usa la administración';
      return;
    }
    const motion =
      row.motion && row.motion !== content.motion ? row.motion : undefined;
    if (await this.hasVideo(content, video)) {
      result.outcome = motion ? 'change-motion' : 'unchanged';
      if (apply && motion) {
        await this.administration.update(null, content.id, { motion });
      }
      return;
    }
    result.outcome = content.videoKey ? 'replace-video' : 'add-video';
    if (apply) {
      await this.withVideo(video, (videoKey) =>
        this.administration.update(null, content.id, { videoKey, motion }),
      );
    }
  }

  private async readVideo(
    row: CsvRow,
    names: string[],
    folder: VideoFolder,
    result: ImportedRow,
  ): Promise<Uint8Array> {
    // Only names from the folder are read, so a path in the CSV leads nowhere.
    const name = names.find((candidate) => same(candidate, row.file));
    if (!name) {
      throw new RowError('El archivo no está en la carpeta, o no es .mp4.');
    }
    const size = await folder.sizeOf(name);
    if (size > MAX_VIDEO_BYTES) {
      throw new RowError('El video pesa más de 10 MB. Comprímelo.');
    }
    if (size > RECOMMENDED_VIDEO_BYTES) {
      result.warnings.push('pesa más de 1,5 MB: conviene comprimirlo');
    }
    const video = await folder.read(name);
    if (!isMp4Video(video)) {
      throw new RowError('El archivo no es un video MP4 válido.');
    }
    return video;
  }

  private async findExisting(
    row: CsvRow,
    slug: string,
    categoryId: string,
  ): Promise<Content | null> {
    const content = await this.contents.findBySlug(slug);
    if (content) {
      // "Papa" and "Papá" share the slug: the video would end up in the wrong sign.
      if (!same(content.label, row.label) || content.type !== row.type) {
        throw new RowError(
          `El identificador "${slug}" ya es de "${content.label}" (${content.type}). Créalo desde la administración con otro.`,
        );
      }
      if (content.categoryId !== categoryId) {
        throw new RowError('Ya existe en otra categoría.');
      }
      return content;
    }
    // An administrator may have changed the slug after an earlier import.
    const { items } = await this.contents.search(
      { categoryId, type: row.type, search: row.label },
      null,
      { page: 1, pageSize: 100 },
    );
    const renamed = items.find((item) => same(item.label, row.label));
    return renamed ? this.contents.findById(renamed.id) : null;
  }

  private async hasVideo(
    content: Content,
    video: Uint8Array,
  ): Promise<boolean> {
    if (!content.videoKey) return false;
    const stored = await this.storage.stat(content.videoKey);
    if (stored?.sizeBytes !== video.length) return false;
    return Buffer.from(await this.storage.read(content.videoKey)).equals(video);
  }

  /** The file is removed if the content could not be saved. */
  private async withVideo(
    video: Uint8Array,
    save: (videoKey: string) => Promise<unknown>,
  ): Promise<void> {
    const videoKey = await this.files.storeVideo(video);
    try {
      await save(videoKey);
    } catch (error) {
      await this.files.remove([videoKey]);
      throw error;
    }
  }

  private assertNotRepeated(
    seen: Map<string, number>,
    value: string,
    row: CsvRow,
    column: string,
  ): void {
    const first = seen.get(value);
    if (first !== undefined && value) {
      throw new RowError(`Repite el ${column} de la fila ${first}.`);
    }
    seen.set(value, row.line);
  }
}

function messageOf(error: Error): string {
  if (!(error instanceof DomainError) || !Array.isArray(error.details)) {
    return error.message;
  }
  const fields = error.details as { messages: string[] }[];
  return fields.flatMap((field) => field.messages).join(' ');
}
