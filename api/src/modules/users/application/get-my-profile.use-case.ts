import type { FileStorage } from '../../../shared/domain/file-storage.port.js';
import { IMAGE_URL_TTL_SECONDS } from '../../../shared/domain/image.js';
import type {
  MembershipService,
  MyMembership,
} from '../../institutions/application/membership.service.js';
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
  /** Signed, valid for 15 minutes. */
  avatarUrl: string | null;
  /** Only the active ones, without deleted institutions. */
  memberships: MyMembership[];
  cameraConsent: boolean;
}

export class GetMyProfileUseCase {
  constructor(
    private readonly documents: LegalDocumentRepository,
    private readonly consents: LegalConsentRepository,
    private readonly storage: FileStorage,
    private readonly memberships: MembershipService,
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
      avatarUrl: user.avatarKey
        ? await this.storage.createDownloadUrl(
            user.avatarKey,
            IMAGE_URL_TTL_SECONDS,
          )
        : null,
      platformRole: user.platformRole,
      memberships: await this.memberships.listMine(user.id),
      cameraConsent: await this.hasCameraConsent(user.id),
    };
  }

  private async hasCameraConsent(userId: string): Promise<boolean> {
    const current = await this.documents.findCurrent(LegalDocumentType.Camera);
    if (!current) return false;
    return (await this.consents.findActive(userId, current.id)) !== null;
  }
}
