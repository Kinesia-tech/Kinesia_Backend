import { DomainError } from '../../../shared/domain/domain-error.js';

export enum ContentType {
  Letter = 'LETTER',
  Number = 'NUMBER',
  Word = 'WORD',
  Phrase = 'PHRASE',
}

export enum ContentMotion {
  Static = 'STATIC',
  Dynamic = 'DYNAMIC',
}

export enum ContentStatus {
  Draft = 'DRAFT',
  Published = 'PUBLISHED',
  Archived = 'ARCHIVED',
}

export interface Content {
  id: string;
  /** The level comes from here. */
  categoryId: string;
  slug: string;
  /** The text people see. */
  label: string;
  type: ContentType;
  motion: ContentMotion;
  supportsCamera: boolean;
  videoKey: string | null;
  thumbnailKey: string | null;
  status: ContentStatus;
  /** Who confirmed that this video shows the right sign. */
  reviewerName: string | null;
  /** The last time. Kept when it goes back to draft: the slug and the type stay fixed (DEC-75). */
  publishedAt: Date | null;
  publishedBy: string | null;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export type NewContent = Pick<
  Content,
  | 'categoryId'
  | 'slug'
  | 'label'
  | 'type'
  | 'motion'
  | 'supportsCamera'
  | 'videoKey'
  | 'thumbnailKey'
  | 'position'
>;
export type ContentChanges = Partial<
  Omit<Content, 'id' | 'createdAt' | 'updatedAt'>
>;

export interface ContentReference {
  id: string;
  slug: string;
  label: string;
}

export const MIN_PHRASE_COMPONENTS = 2;
export const MAX_PHRASE_COMPONENTS = 20;

/** For people who are not administrators, a draft does not exist either. */
export class ContentNotFoundError extends DomainError {
  constructor() {
    super('not-found', 'NOT_FOUND', 'El contenido no existe.');
  }
}

export class SlugTakenError extends DomainError {
  constructor(slug: string) {
    super(
      'conflict',
      'SLUG_TAKEN',
      `Ya existe un contenido con el identificador "${slug}". Escribe otro.`,
      { slug },
    );
  }
}

export class SlugAndTypeFixedError extends DomainError {
  constructor() {
    super(
      'conflict',
      'SLUG_AND_TYPE_FIXED',
      'El identificador y el tipo no cambian después de publicar.',
    );
  }
}

export class ContentWithoutVideoError extends DomainError {
  constructor() {
    super(
      'conflict',
      'CONTENT_WITHOUT_VIDEO',
      'Carga un video antes de publicar.',
    );
  }
}

export class PhraseNotReadyError extends DomainError {
  constructor(unpublished: ContentReference[]) {
    super(
      'conflict',
      'PHRASE_NOT_READY',
      unpublished.length > 0
        ? `Estas señas de la frase no están publicadas: ${labelsOf(unpublished)}.`
        : `Una frase necesita al menos ${MIN_PHRASE_COMPONENTS} señas.`,
      { unpublished },
    );
  }
}

export class ContentInPublishedPhraseError extends DomainError {
  constructor(phrases: ContentReference[]) {
    super(
      'conflict',
      'CONTENT_IN_PUBLISHED_PHRASE',
      `Esta seña forma parte de frases publicadas: ${labelsOf(phrases)}. Archívalas primero o quítala de ellas.`,
      { phrases },
    );
  }
}

const labelsOf = (contents: ContentReference[]) =>
  contents.map((content) => content.label).join(', ');
