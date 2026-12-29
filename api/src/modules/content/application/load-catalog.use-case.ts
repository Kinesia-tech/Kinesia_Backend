import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import { LevelCode } from '../domain/catalog.js';
import type { CatalogRepository } from '../domain/catalog.repository.js';
import { ContentMotion, ContentType } from '../domain/content.js';
import type { ContentRepository } from '../domain/content.repository.js';
import { contentSlug, slugify } from '../domain/slug.js';

const LEVELS = [
  {
    code: LevelCode.Basic,
    name: 'Básico',
    categories: ['Abecedario', 'Números', 'Saludos'],
  },
  {
    code: LevelCode.Intermediate,
    name: 'Intermedio',
    categories: ['Lugares', 'Comida', 'Familia'],
  },
  { code: LevelCode.Advanced, name: 'Avanzado', categories: ['Frases'] },
];
const UNLOCK_THRESHOLD = 80;
const ALPHABET = [...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'];
const ALPHABET_CATEGORY = 'abecedario';

/** Adds what is missing. It never changes what an administrator edited. */
export class LoadCatalogUseCase {
  constructor(
    private readonly catalog: CatalogRepository,
    private readonly contents: ContentRepository,
    private readonly transactions: TransactionRunner,
  ) {}

  execute(): Promise<{ categories: number; letters: number }> {
    return this.transactions.run(async () => {
      const created = { categories: 0, letters: 0 };
      for (const [index, { code, name, categories }] of LEVELS.entries()) {
        const level = await this.catalog.ensureLevel({
          code,
          name,
          position: index + 1,
          unlockThreshold: UNLOCK_THRESHOLD,
        });
        for (const [order, category] of categories.entries()) {
          const slug = slugify(category);
          if (await this.catalog.findCategoryBySlug(slug)) continue;
          await this.catalog.createCategory({
            levelId: level.id,
            slug,
            name: category,
            description: null,
            position: order + 1,
          });
          created.categories++;
        }
      }
      const category = await this.catalog.findCategoryBySlug(ALPHABET_CATEGORY);
      for (const [index, letter] of ALPHABET.entries()) {
        const slug = contentSlug(ContentType.Letter, letter);
        if (!category || (await this.contents.findBySlug(slug))) continue;
        await this.contents.create({
          categoryId: category.id,
          slug,
          label: letter,
          type: ContentType.Letter,
          // Some letters move in LSC. Someone who knows it must say which (PEN-15).
          motion: ContentMotion.Static,
          supportsCamera: false,
          videoKey: null,
          thumbnailKey: null,
          position: index + 1,
        });
        created.letters++;
      }
      return created;
    });
  }
}
