import { In, type Repository } from 'typeorm';
import { InvalidFieldError } from '../../../shared/domain/domain-error.js';
import { type PageRequest, toOffset } from '../../../shared/domain/page.js';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import { toLikeTerm } from '../../../shared/infrastructure/like-term.js';
import { isUniqueViolation } from '../../../shared/infrastructure/postgres-errors.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import {
  type Content,
  type ContentChanges,
  type ContentReference,
  ContentStatus,
  type NewContent,
  SlugTakenError,
} from '../domain/content.js';
import type {
  ContentDetails,
  ContentFilters,
  ContentRepository,
} from '../domain/content.repository.js';
import { slugify } from '../domain/slug.js';
import { ContentComponentOrmEntity } from './content-component.orm-entity.js';
import { toContent } from './content.mappers.js';
import {
  CONTENTS_SLUG_UNIQUE,
  CONTENTS_THUMBNAIL_UNIQUE,
  CONTENTS_VIDEO_UNIQUE,
  ContentOrmEntity,
} from './content.orm-entity.js';

const FROM = `
  FROM contents c
  JOIN categories g ON g.id = c.category_id
  JOIN levels l ON l.id = g.level_id
  LEFT JOIN user_content_progress p ON p.content_id = c.id AND p.user_id = $1
  WHERE ($2::uuid IS NULL OR c.id = $2)
    AND ($3::public.content_status IS NULL OR c.status = $3)
    AND ($4::public.level_code IS NULL OR l.code = $4)
    AND ($5::uuid IS NULL OR c.category_id = $5)
    AND ($6::public.content_type IS NULL OR c.type = $6)
    AND ($7::text IS NULL OR c.label ILIKE $7 OR c.slug LIKE $8)`;

const DETAILS = `
  SELECT c.id, c.slug, c.label, c.type, c.motion, c.supports_camera AS "supportsCamera",
    c.video_key AS "videoKey", c.thumbnail_key AS "thumbnailKey", c.status,
    c.reviewer_name AS "reviewerName", c.published_at AS "publishedAt",
    c.published_by AS "publishedBy", c.position,
    c.created_at AS "createdAt", c.updated_at AS "updatedAt", l.code AS "levelCode",
    json_build_object('id', g.id, 'name', g.name) AS category,
    json_build_object('practiced', p.last_practiced_at IS NOT NULL,
      'mastered', p.mastered_at IS NOT NULL) AS progress,
    (SELECT coalesce(json_agg(json_build_object('position', x.position,
        'contentId', s.id, 'label', s.label) ORDER BY x.position), '[]')
      FROM content_components x JOIN contents s ON s.id = x.component_id
      WHERE x.phrase_id = c.id) AS components`;

// Tables of other modules are read by name (DEC-67).
export class TypeormContentRepository implements ContentRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<ContentOrmEntity> {
    return this.unitOfWork.manager.getRepository(ContentOrmEntity);
  }

  private get components(): Repository<ContentComponentOrmEntity> {
    return this.unitOfWork.manager.getRepository(ContentComponentOrmEntity);
  }

  create(content: NewContent): Promise<Content> {
    return this.translatingDuplicates(content.slug, async () =>
      toContent(await insertRow(this.rows, content)),
    );
  }

  async findById(id: string): Promise<Content | null> {
    const row = await this.rows.findOneBy({ id });
    return row && toContent(row);
  }

  async findBySlug(slug: string): Promise<Content | null> {
    const row = await this.rows.findOneBy({ slug });
    return row && toContent(row);
  }

  async findByIds(ids: string[]): Promise<Content[]> {
    return (await this.rows.findBy({ id: In(ids) })).map(toContent);
  }

  async lockByIds(ids: string[]): Promise<Content[]> {
    const rows = await this.rows.find({
      where: { id: In(ids) },
      order: { id: 'ASC' },
      lock: { mode: 'for_no_key_update' },
    });
    return rows.map(toContent);
  }

  async update(id: string, changes: ContentChanges): Promise<void> {
    await this.translatingDuplicates(changes.slug, () =>
      this.rows.update({ id }, changes),
    );
  }

  async nextPosition(categoryId: string): Promise<number> {
    return ((await this.rows.maximum('position', { categoryId })) ?? 0) + 1;
  }

  async listComponentIds(phraseId: string): Promise<string[]> {
    const rows = await this.components.find({
      where: { phraseId },
      order: { position: 'ASC' },
    });
    return rows.map((row) => row.componentId);
  }

  async setComponents(phraseId: string, componentIds: string[]): Promise<void> {
    await this.components.delete({ phraseId });
    if (componentIds.length === 0) return;
    await this.components.insert(
      componentIds.map((componentId, index) => ({
        phraseId,
        componentId,
        position: index + 1,
      })),
    );
  }

  listPhrasesWith(
    componentId: string,
    status?: ContentStatus,
  ): Promise<ContentReference[]> {
    return this.unitOfWork.manager.query(
      `SELECT c.id, c.slug, c.label FROM contents c
       WHERE ($2::public.content_status IS NULL OR c.status = $2)
         AND EXISTS (SELECT 1 FROM content_components x
           WHERE x.phrase_id = c.id AND x.component_id = $1)
       ORDER BY c.label, c.id`,
      [componentId, status ?? null],
    );
  }

  async search(
    filters: ContentFilters,
    userId: string | null,
    page: PageRequest,
  ): Promise<{ items: ContentDetails[]; total: number }> {
    const { skip, take } = toOffset(page);
    const { search } = filters;
    // The slug has no accents: "papa" finds "Papá".
    const slug = search ? slugify(search) : '';
    const values = [
      userId,
      filters.id ?? null,
      filters.status ?? null,
      filters.levelCode ?? null,
      filters.categoryId ?? null,
      filters.type ?? null,
      search ? toLikeTerm(search) : null,
      slug ? toLikeTerm(slug) : null,
    ];
    const { manager } = this.unitOfWork;
    const [count] = await manager.query<{ total: number }[]>(
      `SELECT count(*)::int AS total ${FROM}`,
      values,
    );
    const items = await manager.query<ContentDetails[]>(
      `${DETAILS} ${FROM}
       ORDER BY l.position, g.position, g.id, c.position, c.id LIMIT $9 OFFSET $10`,
      [...values, take, skip],
    );
    return { items, total: count?.total ?? 0 };
  }

  async listPublished(): Promise<Content[]> {
    const rows = await this.rows.find({
      where: { status: ContentStatus.Published },
      order: { slug: 'ASC' },
    });
    return rows.map(toContent);
  }

  private async translatingDuplicates<T>(
    slug: string | undefined,
    work: () => Promise<T>,
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (isUniqueViolation(error, CONTENTS_SLUG_UNIQUE)) {
        throw new SlugTakenError(slug ?? '');
      }
      for (const [constraint, field] of [
        [CONTENTS_VIDEO_UNIQUE, 'videoKey'],
        [CONTENTS_THUMBNAIL_UNIQUE, 'thumbnailKey'],
      ] as const) {
        if (isUniqueViolation(error, constraint)) {
          throw new InvalidFieldError(
            field,
            'Este archivo ya se usa en otro contenido.',
          );
        }
      }
      throw error;
    }
  }
}
