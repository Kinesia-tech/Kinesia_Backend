import type {
  ImageOwner,
  ImageUploadService,
} from '../../../shared/application/image-upload.service.js';
import type { FileStorage } from '../../../shared/domain/file-storage.port.js';
import {
  IMAGE_URL_TTL_SECONDS,
  type ImageType,
} from '../../../shared/domain/image.js';
import {
  createPage,
  type Page,
  type PageRequest,
} from '../../../shared/domain/page.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import {
  type Institution,
  InstitutionNotFoundError,
} from '../domain/institution.js';
import type {
  InstitutionFilters,
  InstitutionRepository,
} from '../domain/institution.repository.js';
import type {
  Member,
  MemberFilters,
  MembershipRepository,
} from '../domain/membership.repository.js';

export interface InstitutionView extends Omit<
  Institution,
  'logoKey' | 'updatedAt'
> {
  /** Signed, valid for 15 minutes. */
  logoUrl: string | null;
}

const logoOf = (institutionId: string): ImageOwner => ({
  folder: 'logos',
  ownerId: institutionId,
});

/** Reads institutions and changes what they manage themselves. InstitutionGuard checks the access. */
export class InstitutionProfileService {
  constructor(
    private readonly institutions: InstitutionRepository,
    private readonly memberships: MembershipRepository,
    private readonly images: ImageUploadService,
    private readonly storage: FileStorage,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  async get(institutionId: string): Promise<InstitutionView> {
    const institution = await this.institutions.findById(institutionId);
    if (!institution) throw new InstitutionNotFoundError();
    return this.toView(institution);
  }

  async list(
    filters: InstitutionFilters,
    page: PageRequest,
  ): Promise<Page<InstitutionView>> {
    const { items, total } = await this.institutions.search(filters, page);
    const views = await Promise.all(items.map((item) => this.toView(item)));
    return createPage(views, total, page);
  }

  async listMembers(
    institutionId: string,
    filters: MemberFilters,
    page: PageRequest,
  ): Promise<Page<Member>> {
    const { items, total } = await this.memberships.searchMembers(
      institutionId,
      filters,
      page,
    );
    return createPage(items, total, page);
  }

  startLogoUpload(
    institutionId: string,
    file: { contentType: ImageType; sizeBytes: number },
  ): Promise<{ uploadUrl: string; key: string }> {
    return this.images.start(logoOf(institutionId), file);
  }

  /** Null deletes the logo. */
  async changeLogo(
    actorId: string,
    institutionId: string,
    logoKey: string | null,
  ): Promise<InstitutionView> {
    const current = await this.institutions.findById(institutionId);
    // Saving the logo already in use must not delete it if a check failed.
    if (logoKey && current?.logoKey !== logoKey) {
      await this.images.verify(logoOf(institutionId), logoKey, 'logoKey');
    }
    const before = await this.transactions.run(async () => {
      const [institution] = await this.institutions.lockByIds([institutionId]);
      if (!institution) throw new InstitutionNotFoundError();
      if (institution.logoKey === logoKey) return institution;
      await this.institutions.update(institutionId, { logoKey });
      await this.audit.record({
        actorUserId: actorId,
        action: 'institution.updated',
        entityType: 'institution',
        entityId: institutionId,
        institutionId,
        metadata: { fields: ['logo'] },
      });
      return institution;
    });
    if (before.logoKey && before.logoKey !== logoKey) {
      // The new logo is already saved: a failure here only leaves an unused file.
      await this.storage.remove(before.logoKey);
    }
    return this.toView({ ...before, logoKey });
  }

  /** Copies field by field, so a new column is never published by accident. */
  async toView(institution: Institution): Promise<InstitutionView> {
    const { id, code, name, contactEmail, logoKey, status, createdAt } =
      institution;
    return {
      id,
      code,
      name,
      contactEmail,
      status,
      createdAt,
      logoUrl: logoKey
        ? await this.storage.createDownloadUrl(logoKey, IMAGE_URL_TTL_SECONDS)
        : null,
    };
  }
}
