import { InvalidFieldError } from '../../../shared/domain/domain-error.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import {
  type Category,
  CategoryNotFoundError,
  type Level,
  type LevelCode,
  LevelMissingError,
} from '../domain/catalog.js';
import type {
  AdminCategory,
  CatalogRepository,
  CategoryTotals,
  LevelTotals,
} from '../domain/catalog.repository.js';
import { MAX_CATEGORY_SLUG, slugify } from '../domain/slug.js';

export interface LevelSummary extends LevelTotals {
  masteredPercent: number;
}

export interface CategoryInput {
  levelCode: LevelCode;
  name: string;
  description?: string | null | undefined;
  /** Last when absent. */
  position?: number | undefined;
}

export class CatalogService {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async listLevels(userId: string): Promise<LevelSummary[]> {
    return (await this.catalog.listLevels(userId)).map((level) => ({
      ...level,
      masteredPercent: percentOf(level.masteredContents, level.totalContents),
    }));
  }

  listCategories(
    userId: string,
    levelCode: LevelCode | undefined,
  ): Promise<CategoryTotals[]> {
    return this.catalog.listCategories(userId, levelCode);
  }

  listForAdministrator(): Promise<AdminCategory[]> {
    return this.catalog.listAdminCategories();
  }

  createCategory(
    actorId: string,
    input: CategoryInput,
  ): Promise<AdminCategory> {
    return this.transactions.run(async () => {
      const slug = slugify(input.name, MAX_CATEGORY_SLUG);
      if (!slug) {
        throw new InvalidFieldError(
          'name',
          'Debe tener al menos una letra o un número.',
        );
      }
      const level = await this.getLevel(input.levelCode);
      const category = await this.catalog.createCategory({
        levelId: level.id,
        slug,
        name: input.name,
        description: input.description ?? null,
        position:
          input.position ?? (await this.catalog.nextCategoryPosition(level.id)),
      });
      await this.record(actorId, 'category.created', category, { slug });
      return this.view(category.id);
    });
  }

  /** The slug stays, whatever the new name. */
  updateCategory(
    actorId: string,
    id: string,
    input: Partial<CategoryInput>,
  ): Promise<AdminCategory> {
    return this.transactions.run(async () => {
      const category = await this.catalog.findCategory(id);
      if (!category) throw new CategoryNotFoundError();
      const { name, description, position } = input;
      const levelId = input.levelCode
        ? (await this.getLevel(input.levelCode)).id
        : undefined;
      const changes = { levelId, name, description, position };
      const fields = (Object.keys(changes) as (keyof typeof changes)[]).filter(
        (field) =>
          changes[field] !== undefined && changes[field] !== category[field],
      );
      if (fields.length > 0) {
        await this.catalog.updateCategory(id, changes);
        await this.record(actorId, 'category.updated', category, { fields });
      }
      return this.view(id);
    });
  }

  private async getLevel(code: LevelCode): Promise<Level> {
    const level = await this.catalog.findLevel(code);
    if (!level) throw new LevelMissingError();
    return level;
  }

  private async view(id: string): Promise<AdminCategory> {
    const all = await this.catalog.listAdminCategories();
    const category = all.find((item) => item.id === id);
    if (!category) throw new CategoryNotFoundError();
    return category;
  }

  private record(
    actorUserId: string,
    action: 'category.created' | 'category.updated',
    category: Category,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    return this.audit.record({
      actorUserId,
      action,
      entityType: 'category',
      entityId: category.id,
      metadata,
    });
  }
}

/** Rounded down, so 79.6 % does not look like the 80 % that opens the next level. */
export const percentOf = (part: number, total: number): number =>
  total === 0 ? 0 : Math.floor((part * 100) / total);
