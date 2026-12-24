import type {
  LegalDocument,
  LegalDocumentDraft,
  LegalDocumentType,
} from './legal-document.js';

export const LEGAL_DOCUMENT_REPOSITORY = Symbol('LEGAL_DOCUMENT_REPOSITORY');

export interface LegalDocumentRepository {
  create(
    draft: LegalDocumentDraft,
    publishedAt: Date | null,
  ): Promise<LegalDocument>;
  /** Changes a document only while it is unpublished. Resolves to false if it was already published. */
  updateUnpublished(
    id: string,
    changes: Pick<LegalDocument, 'title' | 'body' | 'publishedAt'>,
  ): Promise<boolean>;
  findByTypeAndVersion(
    type: LegalDocumentType,
    version: string,
  ): Promise<LegalDocument | null>;
  /** The most recently published document of a type. */
  findCurrent(type: LegalDocumentType): Promise<LegalDocument | null>;
}
