import { IsNull, Not, type Repository } from 'typeorm';
import { insertRow } from '../../../shared/infrastructure/insert-row.js';
import type { TypeormUnitOfWork } from '../../../shared/infrastructure/typeorm-unit-of-work.js';
import type { LegalDocumentRepository } from '../domain/legal-document.repository.js';
import type {
  LegalDocument,
  LegalDocumentDraft,
  LegalDocumentType,
} from '../domain/legal-document.js';
import { LegalDocumentOrmEntity } from './legal-document.orm-entity.js';
import { toLegalDocument } from './legal.mappers.js';

export class TypeormLegalDocumentRepository implements LegalDocumentRepository {
  constructor(private readonly unitOfWork: TypeormUnitOfWork) {}

  private get rows(): Repository<LegalDocumentOrmEntity> {
    return this.unitOfWork.manager.getRepository(LegalDocumentOrmEntity);
  }

  async create(
    draft: LegalDocumentDraft,
    publishedAt: Date | null,
  ): Promise<LegalDocument> {
    return toLegalDocument(
      await insertRow(this.rows, { ...draft, publishedAt }),
    );
  }

  async updateUnpublished(
    id: string,
    changes: Pick<LegalDocument, 'title' | 'body' | 'publishedAt'>,
  ): Promise<boolean> {
    const result = await this.rows.update(
      { id, publishedAt: IsNull() },
      changes,
    );
    return result.affected === 1;
  }

  async findByTypeAndVersion(
    type: LegalDocumentType,
    version: string,
  ): Promise<LegalDocument | null> {
    const row = await this.rows.findOneBy({ type, version });
    return row && toLegalDocument(row);
  }

  async findCurrent(type: LegalDocumentType): Promise<LegalDocument | null> {
    const row = await this.rows.findOne({
      where: { type, publishedAt: Not(IsNull()) },
      order: { publishedAt: 'DESC' },
    });
    return row && toLegalDocument(row);
  }
}
