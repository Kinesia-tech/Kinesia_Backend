import type { LegalConsentRepository } from '../../legal/domain/legal-consent.repository.js';
import type { LegalDocumentRepository } from '../../legal/domain/legal-document.repository.js';
import { LegalDocumentType } from '../../legal/domain/legal-document.js';
import type { User } from '../domain/user.js';

/** `Me` of FRONTEND_INTEGRATION §3. */
export interface MyProfile extends Pick<
  User,
  | 'id'
  | 'userCode'
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'phone'
  | 'birthDate'
  | 'platformRole'
> {
  /** Always null until stage 3 adds file storage. */
  avatarUrl: string | null;
  /** Always empty until stage 4 adds institutions. */
  memberships: never[];
  cameraConsent: boolean;
}

export class GetMyProfileUseCase {
  constructor(
    private readonly documents: LegalDocumentRepository,
    private readonly consents: LegalConsentRepository,
  ) {}

  /** Copies field by field, so nothing private (such as the password hash) can slip in. */
  async execute(user: User): Promise<MyProfile> {
    return {
      id: user.id,
      userCode: user.userCode,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      birthDate: user.birthDate,
      avatarUrl: null,
      platformRole: user.platformRole,
      memberships: [],
      cameraConsent: await this.hasCameraConsent(user.id),
    };
  }

  private async hasCameraConsent(userId: string): Promise<boolean> {
    const current = await this.documents.findCurrent(LegalDocumentType.Camera);
    if (!current) return false;
    return (await this.consents.findActive(userId, current.id)) !== null;
  }
}
