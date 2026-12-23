import type { LegalDocument } from './legal-document.js';

export enum ConsentAcceptedAs {
  Self = 'SELF',
  LegalGuardian = 'LEGAL_GUARDIAN',
}

export interface LegalConsent {
  id: string;
  userId: string;
  /** Points to the exact version that was accepted. */
  documentId: string;
  acceptedAs: ConsentAcceptedAs;
  acceptedAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface ConsentWithDocument {
  consent: LegalConsent;
  document: Pick<LegalDocument, 'type' | 'version'>;
}

export type NewLegalConsent = Pick<
  LegalConsent,
  'userId' | 'documentId' | 'acceptedAs' | 'acceptedAt'
>;
