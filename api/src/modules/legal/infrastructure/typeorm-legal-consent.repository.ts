import { IsNull, type Repository } from 'typeorm';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { LegalConsentRepository } from '../domain/legal-consent.repository.js';
import type { NewLegalConsent, LegalConsent } from '../domain/legal-consent.js';
import { LegalConsentOrmEntity } from './legal-consent.orm-entity.js';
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
}
