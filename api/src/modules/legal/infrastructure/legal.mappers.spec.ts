import { describe, expect, it } from 'vitest';
import { ConsentAcceptedAs } from '../domain/legal-consent.js';
import { LegalConsentOrmEntity } from './legal-consent.orm-entity.js';
import { toLegalConsent } from './legal.mappers.js';

describe('legal mappers', () => {
  it('turns a consent row into a plain domain object', () => {
    const at = new Date('2026-12-23T00:00:00Z');
    const consent = {
      id: 'c',
      userId: 'u',
      documentId: 'd',
      acceptedAs: ConsentAcceptedAs.LegalGuardian,
      acceptedAt: at,
      revokedAt: null,
      createdAt: at,
    };
    expect(
      toLegalConsent(Object.assign(new LegalConsentOrmEntity(), consent)),
    ).toStrictEqual(consent);
  });
});
