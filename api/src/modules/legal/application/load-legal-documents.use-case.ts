import type { Clock } from '../../../shared/domain/clock.port.js';
import type { LegalDocumentRepository } from '../domain/legal-document.repository.js';
import {
  findPlaceholders,
  type LegalDocumentDraft,
} from '../domain/legal-document.js';

export type LoadOutcome =
  'created' | 'updated' | 'unchanged' | 'needs-new-version';

export interface LoadedLegalDocument {
  type: LegalDocumentDraft['type'];
  version: string;
  outcome: LoadOutcome;
  published: boolean;
  placeholders: string[];
}

export interface LoadLegalDocumentsInput {
  drafts: LegalDocumentDraft[];
  /** False in production: nobody should accept a text with blanks (DEC-45). */
  publishIncomplete: boolean;
}

export class LoadLegalDocumentsUseCase {
  constructor(
    private readonly documents: LegalDocumentRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    input: LoadLegalDocumentsInput,
  ): Promise<LoadedLegalDocument[]> {
    const loaded: LoadedLegalDocument[] = [];
    for (const draft of input.drafts) {
      loaded.push(await this.load(draft, input.publishIncomplete));
    }
    return loaded;
  }

  private async load(
    draft: LegalDocumentDraft,
    publishIncomplete: boolean,
  ): Promise<LoadedLegalDocument> {
    const placeholders = findPlaceholders(draft.body);
    const publish = publishIncomplete || placeholders.length === 0;
    const publishedAt = publish ? this.clock.now() : null;
    const report = (
      outcome: LoadOutcome,
      published: boolean,
    ): LoadedLegalDocument => ({
      type: draft.type,
      version: draft.version,
      outcome,
      published,
      placeholders,
    });

    const existing = await this.documents.findByTypeAndVersion(
      draft.type,
      draft.version,
    );
    if (!existing) {
      await this.documents.create(draft, publishedAt);
      return report('created', publish);
    }

    const sameText =
      existing.title === draft.title && existing.body === draft.body;
    if (existing.publishedAt) {
      return report(sameText ? 'unchanged' : 'needs-new-version', true);
    }
    if (sameText && !publish) {
      return report('unchanged', false);
    }
    const updated = await this.documents.updateUnpublished(existing.id, {
      title: draft.title,
      body: draft.body,
      publishedAt,
    });
    // Someone published it between the read and the write.
    return updated
      ? report('updated', publish)
      : report('needs-new-version', true);
  }
}
