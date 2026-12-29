import type { EmailSender } from '../../../shared/domain/email-sender.port.js';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import { createWithPublicCode } from '../../../shared/domain/public-code.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { AuditAction } from '../../audit/domain/audit-entry.js';
import type { PasswordLinkService } from '../../auth/application/password-link.service.js';
import { PasswordTokenPurpose } from '../../auth/domain/password-token.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import {
  EmailTakenError,
  normalizeEmail,
  PlatformRole,
  type User,
  UserStatus,
} from '../../users/domain/user.js';
import {
  AlreadyActivatedError,
  type Institution,
  InstitutionDeletedError,
  InstitutionNotFoundError,
  InstitutionStatus,
} from '../domain/institution.js';
import type { InstitutionRepository } from '../domain/institution.repository.js';
import { AdministratorNotActiveError } from '../domain/membership.js';
import type { MembershipRepository } from '../domain/membership.repository.js';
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
    private readonly users: UserRepository,
    private readonly links: PasswordLinkService,
    private readonly audit: AuditService,
    private readonly emailSender: EmailSender,
    private readonly transactions: TransactionRunner,
  ) {}

  /** The link is null when the email already had an account: that person keeps their password. */
  async create(
    input: CreateInstitutionInput,
  ): Promise<{ institution: Institution; activationUrl: string | null }> {
    const { institution, administrator, activationUrl } =
      await this.transactions.run(async () => {
        const { user, isNew } = await this.findOrCreateAdministrator(input);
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
          metadata: { administratorId: user.id, newAccount: isNew },
        });
        await this.membershipService.start({
          actorId: input.actorId,
          institutionId: institution.id,
          userId: user.id,
          role: MembershipRole.InstitutionAdmin,
        });
        return {
          institution,
          administrator: user,
          activationUrl: isNew
            ? await this.links.create(user.id, PasswordTokenPurpose.Activation)
            : null,
        };
      });

    // Outside the transaction: a failed email does not undo anything (INSTRUCTIONS §13).
    if (activationUrl) {
      await this.sendActivation(administrator, institution, activationUrl);
    } else {
      await this.emailSender.send({
        to: administrator.email,
        subject: 'Ahora administras un colegio en Kinesia',
        text: [
          `Hola, ${administrator.firstName}:`,
          `Tu cuenta ahora administra el colegio ${institution.name}. Entra con tu contraseña de siempre.`,
        ].join('\n\n'),
      });
    }
    return { institution, activationUrl };
  }

  /** Earlier links stop working. */
  async renewActivationLink(
    actorId: string,
    institutionId: string,
  ): Promise<string> {
    const { administrator, institution, activationUrl } =
      await this.transactions.run(async () => {
        const institution = await this.getUsable(institutionId);
        const administrator =
          await this.lockPendingAdministrator(institutionId);
        await this.links.consumeAllOfUser(administrator.id);
        const activationUrl = await this.links.create(
          administrator.id,
          PasswordTokenPurpose.Activation,
        );
        await this.audit.record({
          actorUserId: actorId,
          action: 'institution.activation_link_renewed',
          entityType: 'institution',
          entityId: institutionId,
          institutionId,
          metadata: { administratorId: administrator.id },
        });
        return { administrator, institution, activationUrl };
      });
    await this.sendActivation(administrator, institution, activationUrl);
    return activationUrl;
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

  private async findOrCreateAdministrator(
    input: CreateInstitutionInput,
  ): Promise<{ user: User; isNew: boolean }> {
    const existing = await this.users.findByEmail(input.adminEmail);
    if (existing) return this.useExisting(existing.id);
    try {
      const user = await createWithPublicCode('KIN', (userCode) =>
        this.users.create({
          userCode,
          firstName: input.adminName,
          lastName: null,
          email: input.adminEmail,
          passwordHash: null,
          birthDate: null,
          platformRole: PlatformRole.User,
        }),
      );
      return { user, isNew: true };
    } catch (error) {
      if (!(error instanceof EmailTakenError)) throw error;
      // The person registered a moment ago, between the search and the insert.
      const registered = await this.users.findByEmail(input.adminEmail);
      if (!registered) throw error;
      return this.useExisting(registered.id);
    }
  }

  private async useExisting(
    userId: string,
  ): Promise<{ user: User; isNew: false }> {
    // Locked, so the account cannot be deleted while it receives the institution.
    const user = await this.users.lockById(userId);
    if (user?.status !== UserStatus.Active) {
      throw new AdministratorNotActiveError();
    }
    return { user, isNew: false };
  }

  private async lockPendingAdministrator(institutionId: string): Promise<User> {
    for (const { userId } of await this.memberships.listActiveByRole(
      institutionId,
      MembershipRole.InstitutionAdmin,
    )) {
      // The lock waits for an activation in progress.
      const user = await this.users.lockById(userId);
      if (user?.status === UserStatus.Active && user.passwordHash === null) {
        return user;
      }
    }
    throw new AlreadyActivatedError();
  }

  private async getUsable(id: string): Promise<Institution> {
    return assertUsable(await this.institutions.findById(id));
  }

  private async lockUsable(id: string): Promise<Institution> {
    const [institution] = await this.institutions.lockByIds([id]);
    return assertUsable(institution);
  }

  private sendActivation(
    administrator: User,
    institution: Institution,
    link: string,
  ): Promise<boolean> {
    return this.emailSender.send({
      to: administrator.email,
      subject: 'Activa la cuenta de tu colegio en Kinesia',
      text: [
        `Hola, ${administrator.firstName}:`,
        `Esta cuenta administra el colegio ${institution.name}. Para definir tu contraseña, abre este enlace. Vence en 7 días y solo sirve una vez:`,
        link,
      ].join('\n\n'),
    });
  }
}

function assertUsable(
  institution: Institution | null | undefined,
): Institution {
  if (!institution) throw new InstitutionNotFoundError();
  if (institution.status === InstitutionStatus.Deleted) {
    throw new InstitutionDeletedError();
  }
  return institution;
}
