import type { EmailSender } from '../../../shared/domain/email-sender.port.js';
import { MembershipRole } from '../../../shared/domain/membership-role.js';
import type { TransactionRunner } from '../../../shared/domain/transaction-runner.port.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { UserStatus } from '../../users/domain/user.js';
import {
  type Institution,
  InstitutionNotFoundError,
  InstitutionStatus,
} from '../domain/institution.js';
import type { InstitutionRepository } from '../domain/institution.repository.js';
import {
  ActiveStudentError,
  AlreadyMemberError,
  MembershipNotFoundError,
  MembershipStatus,
  PersonNotFoundError,
} from '../domain/membership.js';
import type {
  Member,
  MembershipRepository,
} from '../domain/membership.repository.js';
import type { MembershipService } from './membership.service.js';

export class TeacherService {
  constructor(
    private readonly institutions: InstitutionRepository,
    private readonly memberships: MembershipRepository,
    private readonly membershipService: MembershipService,
    private readonly users: UserRepository,
    private readonly emailSender: EmailSender,
    private readonly transactions: TransactionRunner,
  ) {}

  /** Takes effect at once: the person does not have to accept it (INSTRUCTIONS §8). */
  async appoint(
    actorId: string,
    institutionId: string,
    userCode: string,
  ): Promise<Member> {
    const { user, membership, institution } = await this.transactions.run(
      async () => {
        const found = await this.users.findByCode(userCode);
        const user = found && (await this.users.lockById(found.id));
        // A blocked account answers the same, so its status is not revealed.
        if (user?.status !== UserStatus.Active) throw new PersonNotFoundError();
        const institution = await this.lockInstitution(institutionId);

        const current = await this.memberships.find(institutionId, user.id);
        if (current?.status === MembershipStatus.Active) {
          throw current.role === MembershipRole.Student
            ? new ActiveStudentError()
            : new AlreadyMemberError();
        }
        const membership = await this.membershipService.start({
          actorId,
          institutionId,
          userId: user.id,
          role: MembershipRole.Teacher,
        });
        return { user, membership, institution };
      },
    );

    await this.emailSender.send({
      to: user.email,
      subject: 'Ahora eres docente en Kinesia',
      text: [
        `Hola, ${user.firstName}:`,
        `El colegio ${institution.name} te nombró docente. Lo verás al entrar con tu cuenta de siempre.`,
      ].join('\n\n'),
    });
    return {
      membershipId: membership.id,
      role: membership.role,
      joinedAt: membership.joinedAt,
      userCode: user.userCode,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  }

  async remove(
    actorId: string,
    institutionId: string,
    membershipId: string,
  ): Promise<void> {
    await this.transactions.run(async () => {
      await this.lockInstitution(institutionId);
      const membership = await this.memberships.findActiveById(
        institutionId,
        membershipId,
      );
      if (membership?.role !== MembershipRole.Teacher) {
        throw new MembershipNotFoundError();
      }
      await this.membershipService.end(actorId, membership, 'TEACHER_REMOVED');
    });
  }

  private async lockInstitution(id: string): Promise<Institution> {
    const [institution] = await this.institutions.lockByIds([id]);
    if (!institution || institution.status === InstitutionStatus.Deleted) {
      throw new InstitutionNotFoundError();
    }
    return institution;
  }
}
