import type { NewLegalConsent, LegalConsent } from './legal-consent.js';

export const LEGAL_CONSENT_REPOSITORY = Symbol('LEGAL_CONSENT_REPOSITORY');

export interface LegalConsentRepository {
  create(consent: NewLegalConsent): Promise<LegalConsent>;
  /** The consent that has not been revoked, if any. */
  findActive(userId: string, documentId: string): Promise<LegalConsent | null>;
}
