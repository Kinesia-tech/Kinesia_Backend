import { In, IsNull, type Repository } from 'typeorm';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { LegalConsentRepository } from '../domain/legal-consent.repository.js';
import type {
  ConsentWithDocument,
  LegalConsent,
  NewLegalConsent,
} from '../domain/legal-consent.js';
import { LegalConsentOrmEntity } from './legal-consent.orm-entity.js';
import { LegalDocumentOrmEntity } from './legal-document.orm-entity.js';
import { toLegalConsent } from './legal.mappers.js';

export class TypeormLegalConsentRepository implements LegalConsentRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<LegalConsentOrmEntity> {
    return this.unitOfWork.manager.getRepository(LegalConsentOrmEntity);
  }

  async create(consent: NewLegalConsent): Promise<LegalConsent> {
    return toLegalConsent(await insertRow(this.rows, consent));
  }

  async findActive(
    userId: string,
    documentId: string,
  ): Promise<LegalConsent | null> {
    const row = await this.rows.findOneBy({
      userId,
      documentId,
      revokedAt: IsNull(),
    });
    return row && toLegalConsent(row);
  }

  async listOfUser(userId: string): Promise<ConsentWithDocument[]> {
    const rows = await this.rows.find({
      where: { userId },
      order: { acceptedAt: 'DESC', id: 'ASC' },
    });
    const documents = await this.unitOfWork.manager
      .getRepository(LegalDocumentOrmEntity)
      .find({
        select: { id: true, type: true, version: true },
        where: { id: In(rows.map((row) => row.documentId)) },
      });
    const byId = new Map(documents.map((document) => [document.id, document]));
    return rows.flatMap((row) => {
      const document = byId.get(row.documentId);
      return document
        ? [
            {
              consent: toLegalConsent(row),
              document: { type: document.type, version: document.version },
            },
          ]
        : [];
    });
  }

  async revoke(id: string, at: Date): Promise<void> {
    await this.rows.update({ id, revokedAt: IsNull() }, { revokedAt: at });
  }
}
