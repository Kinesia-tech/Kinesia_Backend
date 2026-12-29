import { randomUUID } from 'node:crypto';
import { AuditService } from '../../src/modules/audit/application/audit.service.js';
import type { AuditEntry } from '../../src/modules/audit/domain/audit-entry.js';
import { CatalogService } from '../../src/modules/content/application/catalog.service.js';
import { CheckContentFilesUseCase } from '../../src/modules/content/application/check-content-files.use-case.js';
import { ContentAdministrationService } from '../../src/modules/content/application/content-administration.service.js';
import { ContentFilesService } from '../../src/modules/content/application/content-files.service.js';
import { DictionaryService } from '../../src/modules/content/application/dictionary.service.js';
import { ImportContentUseCase } from '../../src/modules/content/application/import-content.use-case.js';
import { LoadCatalogUseCase } from '../../src/modules/content/application/load-catalog.use-case.js';
import {
  type Category,
  CategoryTakenError,
  type Level,
} from '../../src/modules/content/domain/catalog.js';
import type { CatalogRepository } from '../../src/modules/content/domain/catalog.repository.js';
import {
  type Content,
  ContentStatus,
  SlugTakenError,
} from '../../src/modules/content/domain/content.js';
import type {
  ContentDetails,
  ContentRepository,
} from '../../src/modules/content/domain/content.repository.js';
import { UploadService } from '../../src/shared/application/upload.service.js';
import type { FileStorage } from '../../src/shared/domain/file-storage.port.js';

const copy = <T>(row: T | undefined) =>
  Promise.resolve(row ? { ...row } : null);
const present = (changes: object) =>
  Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  );

/** Every content use case over in-memory ports. The searches are tested against PostgreSQL. */
export function createContentFakes() {
  const db = {
    levels: [] as Level[],
    categories: [] as Category[],
    contents: [] as Content[],
    components: new Map<string, string[]>(),
    practiced: [] as string[],
    audit: [] as AuditEntry[],
  };
  const files = new Map<string, { body: Uint8Array; contentType: string }>();
  const storage: FileStorage = {
    createUploadUrl: ({ key }) => Promise.resolve(`https://put/${key}`),
    createDownloadUrl: (key, ttl) =>
      Promise.resolve(`https://get/${key}?ttl=${ttl}`),
    stat: (key) => {
      const file = files.get(key);
      return Promise.resolve(
        file
          ? { sizeBytes: file.body.length, contentType: file.contentType }
          : null,
      );
    },
    read: (key) => Promise.resolve(files.get(key)?.body ?? new Uint8Array()),
    write: (key, body, contentType) => {
      files.set(key, { body, contentType });
      return Promise.resolve();
    },
    remove: (key) => Promise.resolve(files.delete(key)),
  };

  const catalog: CatalogRepository = {
    findLevel: (code) => copy(db.levels.find((row) => row.code === code)),
    ensureLevel: (level) => {
      let row = db.levels.find((item) => item.code === level.code);
      if (!row) {
        row = { id: randomUUID(), ...level };
        db.levels.push(row);
      }
      return Promise.resolve(row);
    },
    listLevels: () =>
      Promise.resolve(
        db.levels.map(({ id, code, name }) => ({
          id,
          code,
          name,
          totalContents: 7,
          practicedContents: 6,
          masteredContents: 5,
        })),
      ),
    createCategory: (input) => {
      if (db.categories.some((row) => row.slug === input.slug)) {
        return Promise.reject(new CategoryTakenError());
      }
      const row = { id: randomUUID(), ...input };
      db.categories.push(row);
      return Promise.resolve({ ...row });
    },
    findCategory: (id) => copy(db.categories.find((row) => row.id === id)),
    findCategoryBySlug: (slug) =>
      copy(db.categories.find((row) => row.slug === slug)),
    updateCategory: (id, changes) => {
      const row = db.categories.find((item) => item.id === id);
      if (row) Object.assign(row, present(changes));
      return Promise.resolve();
    },
    nextCategoryPosition: (levelId) =>
      Promise.resolve(
        db.categories.filter((row) => row.levelId === levelId).length + 1,
      ),
    listCategories: () => Promise.resolve([]),
    listAdminCategories: () =>
      Promise.resolve(
        db.categories.map(({ levelId, ...row }) => ({
          ...row,
          levelCode: db.levels.find((level) => level.id === levelId)!.code,
          draftCount: 0,
          publishedCount: 0,
          archivedCount: 0,
        })),
      ),
  };

  const details = (row: Content): ContentDetails => {
    const { categoryId, ...content } = row;
    const category = db.categories.find((item) => item.id === categoryId)!;
    return {
      ...content,
      category: { id: category.id, name: category.name },
      levelCode: db.levels.find((level) => level.id === category.levelId)!.code,
      components: (db.components.get(row.id) ?? []).map((contentId, index) => ({
        position: index + 1,
        contentId,
        label: db.contents.find((item) => item.id === contentId)!.label,
      })),
      progress: { practiced: db.practiced.includes(row.id), mastered: false },
    };
  };
  const byIds = (ids: string[]) =>
    Promise.resolve(
      db.contents
        .filter((row) => ids.includes(row.id))
        .map((row) => ({ ...row })),
    );
  const contents: ContentRepository = {
    create: (input) => {
      if (db.contents.some((row) => row.slug === input.slug)) {
        return Promise.reject(new SlugTakenError(input.slug));
      }
      const row: Content = {
        id: randomUUID(),
        ...input,
        status: ContentStatus.Draft,
        reviewerName: null,
        publishedAt: null,
        publishedBy: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      db.contents.push(row);
      return Promise.resolve({ ...row });
    },
    findById: (id) => copy(db.contents.find((row) => row.id === id)),
    findBySlug: (slug) => copy(db.contents.find((row) => row.slug === slug)),
    findByIds: byIds,
    lockByIds: byIds,
    update: (id, changes) => {
      const row = db.contents.find((item) => item.id === id);
      if (row) Object.assign(row, present(changes));
      return Promise.resolve();
    },
    nextPosition: (categoryId) =>
      Promise.resolve(
        db.contents.filter((row) => row.categoryId === categoryId).length + 1,
      ),
    listComponentIds: (id) => Promise.resolve(db.components.get(id) ?? []),
    setComponents: (id, ids) => {
      db.components.set(id, ids);
      return Promise.resolve();
    },
    listPhrasesWith: (id, status) =>
      Promise.resolve(
        db.contents
          .filter(
            (row) =>
              db.components.get(row.id)?.includes(id) &&
              (!status || row.status === status),
          )
          .map(({ id: phraseId, slug, label }) => ({
            id: phraseId,
            slug,
            label,
          })),
      ),
    search: (filters) => {
      const items = db.contents
        .filter(
          (row) =>
            (!filters.id || row.id === filters.id) &&
            (!filters.categoryId || row.categoryId === filters.categoryId) &&
            (!filters.search || row.label.includes(filters.search)) &&
            (!filters.status || row.status === filters.status),
        )
        .map(details);
      return Promise.resolve({ items, total: items.length });
    },
    listPublished: () =>
      Promise.resolve(
        db.contents.filter((row) => row.status === ContentStatus.Published),
      ),
  };

  const clock = { now: () => new Date('2026-12-29T15:00:00Z') };
  const audit = new AuditService({
    append: (entry) => {
      db.audit.push(entry);
      return Promise.resolve();
    },
  });
  const transactions = { run: <T>(work: () => Promise<T>) => work() };
  const contentFiles = new ContentFilesService(
    new UploadService(storage),
    storage,
  );
  const administration = new ContentAdministrationService(
    contents,
    catalog,
    contentFiles,
    audit,
    transactions,
    clock,
  );
  return {
    db,
    files,
    storage,
    catalogRepository: catalog,
    contents,
    contentFiles,
    administration,
    catalog: new CatalogService(catalog, audit, transactions),
    dictionary: new DictionaryService(
      contents,
      {
        markPracticed: (_userId, contentId) => {
          db.practiced.push(contentId);
          return Promise.resolve();
        },
      },
      storage,
      clock,
    ),
    importer: new ImportContentUseCase(
      contents,
      catalog,
      contentFiles,
      administration,
      storage,
    ),
    load: new LoadCatalogUseCase(catalog, contents, transactions),
    check: new CheckContentFilesUseCase(contents, storage),
  };
}
