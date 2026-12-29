import type { PageRequest } from '../../../shared/domain/page.js';
import type { LevelCode } from './catalog.js';
import type {
  Content,
  ContentChanges,
  ContentReference,
  ContentStatus,
  ContentType,
  NewContent,
} from './content.js';

export const CONTENT_REPOSITORY = Symbol('CONTENT_REPOSITORY');

export interface ContentFilters {
  id?: string | undefined;
  status?: ContentStatus | undefined;
  levelCode?: LevelCode | undefined;
  categoryId?: string | undefined;
  type?: ContentType | undefined;
  /** Part of the text, with or without accents. */
  search?: string | undefined;
}

export interface PhraseComponent {
  /** Order in LSC, from 1. */
  position: number;
  contentId: string;
  label: string;
}

export interface ContentDetails extends Omit<Content, 'categoryId'> {
  levelCode: LevelCode;
  category: { id: string; name: string };
  components: PhraseComponent[];
  progress: { practiced: boolean; mastered: boolean };
}

export interface ContentRepository {
  /** Throws SlugTakenError or FileInUseError on duplicates. */
  create(content: NewContent): Promise<Content>;
  findById(id: string): Promise<Content | null>;
  findBySlug(slug: string): Promise<Content | null>;
  findByIds(ids: string[]): Promise<Content[]>;
  /**
   * Reads them and makes other lockers wait until the transaction ends. Always in the same order. To
   * lock a phrase and its signs, the phrase goes first: a sign is never a phrase.
   */
  lockByIds(ids: string[]): Promise<Content[]>;
  /** Absent fields keep their value. Throws like `create`. */
  update(id: string, changes: ContentChanges): Promise<void>;
  nextPosition(categoryId: string): Promise<number>;

  /** In order, with repetitions. */
  listComponentIds(phraseId: string): Promise<string[]>;
  setComponents(phraseId: string, componentIds: string[]): Promise<void>;
  listPhrasesWith(
    componentId: string,
    status?: ContentStatus,
  ): Promise<ContentReference[]>;

  /** In the order of the catalog. The progress is that of the person, if there is one. */
  search(
    filters: ContentFilters,
    userId: string | null,
    page: PageRequest,
  ): Promise<{ items: ContentDetails[]; total: number }>;
  listPublished(): Promise<Content[]>;
}
