import { MembershipRole } from '../../../shared/domain/membership-role.js';
import { createWithPublicCode } from '../../../shared/domain/public-code.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { AuditAction } from '../../audit/domain/audit-entry.js';
import { normalizeEmail } from '../../users/domain/user.js';
import {
  type Institution,
  InstitutionDeletedError,
  InstitutionNotFoundError,
  InstitutionStatus,
  InstitutionWithoutAdministratorError,
} from '../domain/institution.js';
import type { InstitutionRepository } from '../domain/institution.repository.js';
import type { MembershipRepository } from '../domain/membership.repository.js';
import {
  assertUsable,
  type InstitutionAdministratorsService,
} from './institution-administrators.service.js';
import type { MembershipService } from './membership.service.js';

const ACTIONS: Record<InstitutionStatus, AuditAction> = {
  [InstitutionStatus.Active]: 'institution.reactivated',
  [InstitutionStatus.Suspended]: 'institution.suspended',
  [InstitutionStatus.Deleted]: 'institution.deleted',
};

export interface CreateInstitutionInput {
  actorId: string;
  name: string;
  contactEmail: string;
  adminEmail: string;
  adminName: string;
}

/** What only the general administrator does with institutions (DEC-04). */
export class InstitutionAdministrationService {
  constructor(
    private readonly institutions: InstitutionRepository,
    private readonly memberships: MembershipRepository,
    private readonly membershipService: MembershipService,
    private readonly administrators: InstitutionAdministratorsService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  /** The link is null when the email already had an account: that person keeps their password. */
  async create(
    input: CreateInstitutionInput,
  ): Promise<{ institution: Institution; activationUrl: string | null }> {
    const { institution, account } = await this.transactions.run(async () => {
      const account = await this.administrators.prepareAccount(
        input.adminEmail,
        input.adminName,
      );
      const institution = await createWithPublicCode('INS', (code) =>
        this.institutions.create({
          code,
          name: input.name,
          contactEmail: normalizeEmail(input.contactEmail),
        }),
      );
      await this.audit.record({
        actorUserId: input.actorId,
        action: 'institution.created',
        entityType: 'institution',
        entityId: institution.id,
        institutionId: institution.id,
        metadata: {
          administratorId: account.user.id,
          newAccount: account.activationUrl !== null,
        },
      });
      await this.membershipService.start({
        actorId: input.actorId,
        institutionId: institution.id,
        userId: account.user.id,
        role: MembershipRole.InstitutionAdmin,
      });
      return { institution, account };
    });
    await this.administrators.notify(account, institution);
    return { institution, activationUrl: account.activationUrl };
  }

  async update(
    actorId: string,
    institutionId: string,
    changes: { name?: string | undefined; contactEmail?: string | undefined },
  ): Promise<Institution> {
    return this.transactions.run(async () => {
      const before = await this.lockUsable(institutionId);
      const after: Institution = {
        ...before,
        name: changes.name ?? before.name,
        contactEmail:
          changes.contactEmail === undefined
            ? before.contactEmail
            : normalizeEmail(changes.contactEmail),
      };
      const fields = (['name', 'contactEmail'] as const).filter(
        (field) => before[field] !== after[field],
      );
      if (fields.length === 0) return before;
      await this.institutions.update(institutionId, {
        name: after.name,
        contactEmail: after.contactEmail,
      });
      await this.audit.record({
        actorUserId: actorId,
        action: 'institution.updated',
        entityType: 'institution',
        entityId: institutionId,
        institutionId,
        metadata: { fields },
      });
      return after;
    });
  }

  /** Memberships are not touched: reactivating the institution gives everyone back their place. */
  async changeStatus(change: {
    actorId: string;
    institutionId: string;
    status: InstitutionStatus;
    reason: string | null;
  }): Promise<Institution> {
    const { actorId, institutionId, status, reason } = change;
    return this.transactions.run(async () => {
      const [institution] = await this.institutions.lockByIds([institutionId]);
      if (!institution) throw new InstitutionNotFoundError();
      if (institution.status === status) return institution;
      if (
        institution.status === InstitutionStatus.Deleted &&
        status !== InstitutionStatus.Active
      ) {
        throw new InstitutionDeletedError();
      }
      if (
        status === InstitutionStatus.Active &&
        (
          await this.memberships.listActiveByRole(
            institutionId,
            MembershipRole.InstitutionAdmin,
          )
        ).length === 0
      ) {
        // Its administrators deleted their accounts while it was deleted.
        throw new InstitutionWithoutAdministratorError();
      }
      await this.institutions.updateStatus(institutionId, status);
      await this.audit.record({
        actorUserId: actorId,
        action: ACTIONS[status],
        entityType: 'institution',
        entityId: institutionId,
        institutionId,
        metadata: { from: institution.status, to: status, reason },
      });
      return { ...institution, status };
    });
  }

  private async lockUsable(id: string): Promise<Institution> {
    const [institution] = await this.institutions.lockByIds([id]);
    return assertUsable(institution);
  }
}
