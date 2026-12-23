import type { Clock } from '../../../shared/domain/clock.port.js';
import { DomainError } from '../../../shared/domain/domain-error.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { LegalConsentRepository } from '../domain/legal-consent.repository.js';
import type { ConsentAcceptedAs } from '../domain/legal-consent.js';
import type { LegalDocumentRepository } from '../domain/legal-document.repository.js';
import {
  type LegalDocument,
  LegalDocumentType,
} from '../domain/legal-document.js';

export class TermsNotAvailableError extends DomainError {
  constructor() {
    super(
      'unavailable',
      'TERMS_NOT_AVAILABLE',
      'Los términos todavía no están publicados. Inténtalo más tarde.',
    );
  }
}

export class ConsentService {
  constructor(
    private readonly documents: LegalDocumentRepository,
    private readonly consents: LegalConsentRepository,
    private readonly audit: AuditService,
    private readonly clock: Clock,
  ) {}

  /** Without published terms nobody can accept them, so no account can start (DEC-45). */
  async getCurrent(): Promise<LegalDocument> {
    const terms = await this.documents.findCurrent(
      LegalDocumentType.TermsAndPrivacy,
    );
    if (!terms) throw new TermsNotAvailableError();
    return terms;
  }

  /** Call it in the same transaction that creates or activates the account. */
  async accept(
    userId: string,
    terms: LegalDocument,
    acceptedAs: ConsentAcceptedAs,
  ): Promise<void> {
    if (await this.consents.findActive(userId, terms.id)) return;
    const consent = await this.consents.create({
      userId,
      documentId: terms.id,
      acceptedAs,
      acceptedAt: this.clock.now(),
    });
    await this.audit.record({
      actorUserId: userId,
      action: 'legal_consent.accepted',
      entityType: 'legal_consent',
      entityId: consent.id,
      metadata: { document: terms.type, version: terms.version, acceptedAs },
    });
  }
}
