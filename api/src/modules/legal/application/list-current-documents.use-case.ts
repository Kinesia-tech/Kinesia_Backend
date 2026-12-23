import type { LegalDocumentRepository } from '../domain/legal-document.repository.js';
import {
  type LegalDocument,
  LegalDocumentType,
} from '../domain/legal-document.js';

export class ListCurrentDocumentsUseCase {
  constructor(private readonly documents: LegalDocumentRepository) {}

  /** One document per type; types without a published version are left out. */
  async execute(): Promise<LegalDocument[]> {
    const current: LegalDocument[] = [];
    for (const type of Object.values(LegalDocumentType)) {
      const document = await this.documents.findCurrent(type);
      if (document) current.push(document);
    }
    return current;
  }
}
