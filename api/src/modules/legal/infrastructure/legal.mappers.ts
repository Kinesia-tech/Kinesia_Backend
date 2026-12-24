import type { LegalConsent } from '../domain/legal-consent.js';
import type { LegalDocument } from '../domain/legal-document.js';
import type { LegalConsentOrmEntity } from './legal-consent.orm-entity.js';
import type { LegalDocumentOrmEntity } from './legal-document.orm-entity.js';

export function toLegalDocument(row: LegalDocumentOrmEntity): LegalDocument {
  return {
    id: row.id,
    type: row.type,
    version: row.version,
    title: row.title,
    body: row.body,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toLegalConsent(row: LegalConsentOrmEntity): LegalConsent {
  return {
    id: row.id,
    userId: row.userId,
    documentId: row.documentId,
    acceptedAs: row.acceptedAs,
    acceptedAt: row.acceptedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}
