import { DomainError } from '../../../shared/domain/domain-error.js';

export enum LevelCode {
  Basic = 'BASIC',
  Intermediate = 'INTERMEDIATE',
  Advanced = 'ADVANCED',
}

export interface Level {
  id: string;
  code: LevelCode;
  name: string;
  position: number;
  /** Percentage of this level that opens the next one. Used from stage 7. */
  unlockThreshold: number;
}

export interface Category {
  id: string;
  levelId: string;
  /** Comes from the first name and never changes. */
  slug: string;
  name: string;
  description: string | null;
  position: number;
}

export type NewCategory = Omit<Category, 'id'>;
export type CategoryChanges = Partial<Omit<Category, 'id' | 'slug'>>;

export class CategoryNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'NOT_FOUND', 'La categoría no existe.');
  }
}

export class CategoryTakenError extends DomainError {
  constructor() {
    super(
      'conflict',
      'CATEGORY_TAKEN',
      'Ya existe una categoría con ese nombre.',
    );
  }
}

/** Run `npm run seed -- catalog`. */
export class LevelMissingError extends DomainError {
  constructor() {
    super(
      'unavailable',
      'CATALOG_NOT_LOADED',
      'Los niveles aún no están cargados.',
    );
  }
}
