import type { Repository } from 'typeorm';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import { isUniqueViolation } from '../../../shared/infrastructure/postgres-errors.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import {
  type Category,
  type CategoryChanges,
  CategoryTakenError,
  type Level,
  type LevelCode,
  type NewCategory,
} from '../domain/catalog.js';
import type {
  AdminCategory,
  CatalogRepository,
  CategoryTotals,
  LevelTotals,
} from '../domain/catalog.repository.js';
import {
  CATEGORIES_SLUG_UNIQUE,
  CategoryOrmEntity,
} from './category.orm-entity.js';
import { toCategory, toLevel } from './content.mappers.js';
import { LevelOrmEntity } from './level.orm-entity.js';

const TOTALS = `
  count(c.id)::int AS "totalContents",
  count(p.last_practiced_at)::int AS "practicedContents",
  count(p.mastered_at)::int AS "masteredContents"`;
const PUBLISHED = `
  LEFT JOIN contents c ON c.category_id = g.id AND c.status = 'PUBLISHED'
  LEFT JOIN user_content_progress p ON p.content_id = c.id AND p.user_id = $1`;
const CATEGORY = `
  SELECT g.id, g.slug, g.name, g.description, g.position, l.code AS "levelCode"`;

// Tables of other modules are read by name (DEC-67).
export class TypeormCatalogRepository implements CatalogRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get levels(): Repository<LevelOrmEntity> {
    return this.unitOfWork.manager.getRepository(LevelOrmEntity);
  }

  private get categories(): Repository<CategoryOrmEntity> {
    return this.unitOfWork.manager.getRepository(CategoryOrmEntity);
  }

  private query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
    return this.unitOfWork.manager.query(sql, values);
  }

  async findLevel(code: LevelCode): Promise<Level | null> {
    const row = await this.levels.findOneBy({ code });
    return row && toLevel(row);
  }

  async ensureLevel(level: Omit<Level, 'id'>): Promise<Level> {
    return (
      (await this.findLevel(level.code)) ??
      toLevel(await insertRow(this.levels, level))
    );
  }

  listLevels(userId: string): Promise<LevelTotals[]> {
    return this.query(
      `SELECT l.id, l.code, l.name, ${TOTALS}
       FROM levels l LEFT JOIN categories g ON g.level_id = l.id ${PUBLISHED}
       GROUP BY l.id ORDER BY l.position`,
      [userId],
    );
  }

  async createCategory(category: NewCategory): Promise<Category> {
    try {
      return toCategory(await insertRow(this.categories, category));
    } catch (error) {
      if (isUniqueViolation(error, CATEGORIES_SLUG_UNIQUE)) {
        throw new CategoryTakenError();
      }
      throw error;
    }
  }

  async findCategory(id: string): Promise<Category | null> {
    const row = await this.categories.findOneBy({ id });
    return row && toCategory(row);
  }

  async findCategoryBySlug(slug: string): Promise<Category | null> {
    const row = await this.categories.findOneBy({ slug });
    return row && toCategory(row);
  }

  async updateCategory(id: string, changes: CategoryChanges): Promise<void> {
    const { levelId, name, description, position } = changes;
    // Listed one by one, so an extra property in the input can never reach another column.
    await this.categories.update(
      { id },
      { levelId, name, description, position },
    );
  }

  async nextCategoryPosition(levelId: string): Promise<number> {
    return ((await this.categories.maximum('position', { levelId })) ?? 0) + 1;
  }

  listCategories(
    userId: string,
    levelCode: LevelCode | undefined,
  ): Promise<CategoryTotals[]> {
    return this.query(
      `${CATEGORY}, ${TOTALS}
       FROM categories g JOIN levels l ON l.id = g.level_id ${PUBLISHED}
       WHERE $2::public.level_code IS NULL OR l.code = $2
       GROUP BY g.id, l.id ORDER BY l.position, g.position, g.name`,
      [userId, levelCode ?? null],
    );
  }

  listAdminCategories(): Promise<AdminCategory[]> {
    return this.query(
      `${CATEGORY},
         (count(c.id) FILTER (WHERE c.status = 'DRAFT'))::int AS "draftCount",
         (count(c.id) FILTER (WHERE c.status = 'PUBLISHED'))::int AS "publishedCount",
         (count(c.id) FILTER (WHERE c.status = 'ARCHIVED'))::int AS "archivedCount"
       FROM categories g JOIN levels l ON l.id = g.level_id
       LEFT JOIN contents c ON c.category_id = g.id
       GROUP BY g.id, l.id ORDER BY l.position, g.position, g.name`,
    );
  }
}
