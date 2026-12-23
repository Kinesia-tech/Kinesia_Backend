import { localDate } from '../../../shared/domain/calendar.js';
import type { Clock } from '../../../shared/domain/clock.port.js';
import { DomainError } from '../../../shared/domain/domain-error.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import { isMinorOn } from '../../users/domain/birth-date.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import type { LegalConsentRepository } from '../domain/legal-consent.repository.js';
import {
  ConsentAcceptedAs,
  type ConsentWithDocument,
} from '../domain/legal-consent.js';
import type { LegalDocumentRepository } from '../domain/legal-document.repository.js';
import { LegalDocumentType } from '../domain/legal-document.js';
import type { ConsentService } from './consent.service.js';

export class DocumentNotCurrentError extends DomainError {
  constructor() {
    super(
      'conflict',
      'DOCUMENT_NOT_CURRENT',
      'Este aviso ya no es el vigente. Lee la versión actual antes de aceptar.',
    );
  }
}

export class CameraConsentUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly documents: LegalDocumentRepository,
    private readonly consents: LegalConsentRepository,
    private readonly consentService: ConsentService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly clock: Clock,
  ) {}

  async accept(userId: string, documentId: string): Promise<void> {
    await this.transactions.run(async () => {
      // One at a time per person, so two clicks do not create two consents.
      const user = await this.users.lockById(userId);
      const current = await this.documents.findCurrent(
        LegalDocumentType.Camera,
      );
      if (!user || current?.id !== documentId) {
        throw new DocumentNotCurrentError();
      }
      const today = localDate(this.clock.now());
      await this.consentService.accept(
        userId,
        current,
        isMinorOn(today, user.birthDate)
          ? ConsentAcceptedAs.LegalGuardian
          : ConsentAcceptedAs.Self,
      );
    });
  }

  /** Also covers consents to earlier versions. Without any, there is nothing to do. */
  async revoke(userId: string): Promise<void> {
    await this.transactions.run(async () => {
      await this.users.lockById(userId);
      const active = (await this.consents.listOfUser(userId)).filter(
        ({ consent, document }) =>
          document.type === LegalDocumentType.Camera && !consent.revokedAt,
      );
      for (const { consent, document } of active) {
        await this.consents.revoke(consent.id, this.clock.now());
        await this.audit.record({
          actorUserId: userId,
          action: 'legal_consent.revoked',
          entityType: 'legal_consent',
          entityId: consent.id,
          metadata: { document: document.type, version: document.version },
        });
      }
    });
  }

  /** The history of one person, newest first: it is their proof of authorization. */
  list(userId: string): Promise<ConsentWithDocument[]> {
    return this.consents.listOfUser(userId);
  }
}
