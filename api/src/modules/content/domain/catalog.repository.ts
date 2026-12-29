import type {
  Category,
  CategoryChanges,
  Level,
  LevelCode,
  NewCategory,
} from './catalog.js';

export const CATALOG_REPOSITORY = Symbol('CATALOG_REPOSITORY');

/** Only published contents count. */
export interface Totals {
  totalContents: number;
  practicedContents: number;
  masteredContents: number;
}

export interface LevelTotals
  extends Pick<Level, 'id' | 'code' | 'name'>, Totals {}

export interface CategoryTotals extends Omit<Category, 'levelId'>, Totals {
  levelCode: LevelCode;
}

export interface AdminCategory extends Omit<Category, 'levelId'> {
  levelCode: LevelCode;
  draftCount: number;
  publishedCount: number;
  archivedCount: number;
}

export interface CatalogRepository {
  findLevel(code: LevelCode): Promise<Level | null>;
  /** Does nothing when the code exists. */
  ensureLevel(level: Omit<Level, 'id'>): Promise<Level>;
  listLevels(userId: string): Promise<LevelTotals[]>;

  /** Throws CategoryTakenError on a duplicate slug. */
  createCategory(category: NewCategory): Promise<Category>;
  findCategory(id: string): Promise<Category | null>;
  findCategoryBySlug(slug: string): Promise<Category | null>;
  /** Absent fields keep their value. */
  updateCategory(id: string, changes: CategoryChanges): Promise<void>;
  nextCategoryPosition(levelId: string): Promise<number>;
  listCategories(
    userId: string,
    levelCode: LevelCode | undefined,
  ): Promise<CategoryTotals[]>;
  listAdminCategories(): Promise<AdminCategory[]>;
}
