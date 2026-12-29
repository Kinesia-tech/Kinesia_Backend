import type { EmailSender } from '../../../shared/domain/email-sender.port.js';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import { createWithPublicCode } from '../../../shared/domain/public-code.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { AuditService } from '../../audit/application/audit.service.js';
import type { PasswordLinkService } from '../../auth/application/password-link.service.js';
import { PasswordTokenPurpose } from '../../auth/domain/password-token.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import {
  EmailTakenError,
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
  SeveralPendingAdministratorsError,
} from '../domain/institution.js';
import type { InstitutionRepository } from '../domain/institution.repository.js';
import {
  ActiveStudentError,
  AdministratorNotActiveError,
  AdministratorNotFoundError,
  AlreadyMemberError,
  type Membership,
  MembershipStatus,
} from '../domain/membership.js';
import type { MembershipRepository } from '../domain/membership.repository.js';
import type { MembershipService } from './membership.service.js';

export interface AdministratorView extends Pick<
  User,
  'userCode' | 'firstName' | 'lastName' | 'email' | 'status'
> {
  membershipId: string;
  joinedAt: Date;
  /** Never opened the activation link: it can be renewed. */
  pendingActivation: boolean;
}

export interface AdministratorAccount {
  user: User;
  /** Null when the account already existed: that person keeps their password. */
  activationUrl: string | null;
}

/** Who manages each institution. Only the general administrator changes it (DEC-68). */
export class InstitutionAdministratorsService {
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

  async list(institutionId: string): Promise<AdministratorView[]> {
    if (!(await this.institutions.findById(institutionId))) {
      throw new InstitutionNotFoundError();
    }
    const views: AdministratorView[] = [];
    for (const membership of await this.listActive(institutionId)) {
      const user = await this.users.findById(membership.userId);
      if (user) views.push(toView(membership, user));
    }
    return views;
  }

  /** Works on a deleted institution too: it needs an administrator before it can come back. */
  async add(input: {
    actorId: string;
    institutionId: string;
    email: string;
    name: string;
  }): Promise<{
    administrator: AdministratorView;
    activationUrl: string | null;
  }> {
    const { actorId, institutionId } = input;
    const { account, institution, membership } = await this.transactions.run(
      async () => {
        const account = await this.prepareAccount(input.email, input.name);
        const [institution] = await this.institutions.lockByIds([
          institutionId,
        ]);
        if (!institution) throw new InstitutionNotFoundError();
        const current = await this.memberships.find(
          institutionId,
          account.user.id,
        );
        if (current?.status === MembershipStatus.Active) {
          throw current.role === MembershipRole.Student
            ? new ActiveStudentError()
            : new AlreadyMemberError();
        }
        const membership = await this.membershipService.start({
          actorId,
          institutionId,
          userId: account.user.id,
          role: MembershipRole.InstitutionAdmin,
        });
        return { account, institution, membership };
      },
    );
    await this.notify(account, institution);
    return {
      administrator: toView(membership, account.user),
      activationUrl: account.activationUrl,
    };
  }

  async remove(
    actorId: string,
    institutionId: string,
    membershipId: string,
  ): Promise<void> {
    await this.transactions.run(async () => {
      // Held until the end, so two removals cannot each count on the other one staying.
      const [institution] = await this.institutions.lockByIds([institutionId]);
      assertUsable(institution);
      const membership = await this.memberships.findActiveById(
        institutionId,
        membershipId,
      );
      if (membership?.role !== MembershipRole.InstitutionAdmin) {
        throw new AdministratorNotFoundError();
      }
      await this.membershipService.assertNotLastAdministrator(
        institutionId,
        membership.userId,
      );
      await this.membershipService.end(
        actorId,
        membership,
        'ADMINISTRATOR_REMOVED',
      );
    });
  }

  /**
   * Earlier links stop working. With several people waiting, `membershipId` says whose it is:
   * handing over someone else's link would give away their account.
   */
  async renewActivationLink(
    actorId: string,
    institutionId: string,
    membershipId?: string,
  ): Promise<string> {
    const { account, institution } = await this.transactions.run(async () => {
      const institution = assertUsable(
        await this.institutions.findById(institutionId),
      );
      const user = await this.lockPending(institutionId, membershipId);
      await this.links.consumeAllOfUser(user.id);
      const activationUrl = await this.links.create(
        user.id,
        PasswordTokenPurpose.Activation,
      );
      await this.audit.record({
        actorUserId: actorId,
        action: 'institution.activation_link_renewed',
        entityType: 'institution',
        entityId: institutionId,
        institutionId,
        metadata: { administratorId: user.id },
      });
      return { account: { user, activationUrl }, institution };
    });
    await this.notify(account, institution);
    return account.activationUrl;
  }

  /** Finds or creates the account and keeps it locked. Call it inside a transaction. */
  async prepareAccount(
    email: string,
    name: string,
  ): Promise<AdministratorAccount> {
    const existing = await this.users.findByEmail(email);
    if (existing) return this.useExisting(existing.id);
    let user: User;
    try {
      user = await createWithPublicCode('KIN', (userCode) =>
        this.users.create({
          userCode,
          firstName: name,
          lastName: null,
          email,
          passwordHash: null,
          birthDate: null,
          platformRole: PlatformRole.User,
        }),
      );
    } catch (error) {
      if (!(error instanceof EmailTakenError)) throw error;
      // The person registered a moment ago, between the search and the insert.
      const registered = await this.users.findByEmail(email);
      if (!registered) throw error;
      return this.useExisting(registered.id);
    }
    return {
      user,
      activationUrl: await this.links.create(
        user.id,
        PasswordTokenPurpose.Activation,
      ),
    };
  }

  /** Call it after the transaction: a failed email does not undo anything (INSTRUCTIONS §13). */
  async notify(
    { user, activationUrl }: AdministratorAccount,
    institution: Institution,
  ): Promise<void> {
    await this.emailSender.send(
      activationUrl
        ? {
            to: user.email,
            subject: 'Activa la cuenta de tu colegio en Kinesia',
            text: [
              `Hola, ${user.firstName}:`,
              `Esta cuenta administra el colegio ${institution.name}. Para definir tu contraseña, abre este enlace. Vence en 7 días y solo sirve una vez:`,
              activationUrl,
            ].join('\n\n'),
          }
        : {
            to: user.email,
            subject: 'Ahora administras un colegio en Kinesia',
            text: [
              `Hola, ${user.firstName}:`,
              `Tu cuenta ahora administra el colegio ${institution.name}. Entra con tu contraseña de siempre.`,
            ].join('\n\n'),
          },
    );
  }

  private listActive(institutionId: string): Promise<Membership[]> {
    return this.memberships.listActiveByRole(
      institutionId,
      MembershipRole.InstitutionAdmin,
    );
  }

  private async useExisting(userId: string): Promise<AdministratorAccount> {
    // Locked, so the account cannot be deleted while it receives the institution.
    const user = await this.users.lockById(userId);
    if (user?.status !== UserStatus.Active) {
      throw new AdministratorNotActiveError();
    }
    return { user, activationUrl: null };
  }

  private async lockPending(
    institutionId: string,
    membershipId: string | undefined,
  ): Promise<User> {
    const all = await this.listActive(institutionId);
    const candidates = membershipId
      ? all.filter((membership) => membership.id === membershipId)
      : all;
    if (membershipId && candidates.length === 0) {
      throw new AdministratorNotFoundError();
    }
    const pending: User[] = [];
    for (const { userId } of candidates) {
      const user = await this.users.findById(userId);
      if (user && isPending(user)) pending.push(user);
    }
    if (pending.length > 1) throw new SeveralPendingAdministratorsError();
    // The lock waits for an activation in progress, so the account is checked again.
    const user = pending[0] && (await this.users.lockById(pending[0].id));
    if (!user || !isPending(user)) throw new AlreadyActivatedError();
    return user;
  }
}

const isPending = (user: User): boolean =>
  user.status === UserStatus.Active && user.passwordHash === null;

function toView(membership: Membership, user: User): AdministratorView {
  return {
    membershipId: membership.id,
    joinedAt: membership.joinedAt,
    userCode: user.userCode,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    status: user.status,
    pendingActivation: user.passwordHash === null,
  };
}

export function assertUsable(
  institution: Institution | null | undefined,
): Institution {
  if (!institution) throw new InstitutionNotFoundError();
  if (institution.status === InstitutionStatus.Deleted) {
    throw new InstitutionDeletedError();
  }
  return institution;
}
