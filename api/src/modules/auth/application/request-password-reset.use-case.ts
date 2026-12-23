import type { EmailSender } from '../../../shared/domain/email-sender.port.js';
import type { UserRepository } from '../../users/domain/user.repository.js';
import { UserStatus } from '../../users/domain/user.js';
import { PasswordTokenPurpose } from '../domain/password-token.js';
import type { PasswordLinkService } from './password-link.service.js';

export class RequestPasswordResetUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly links: PasswordLinkService,
    private readonly emailSender: EmailSender,
  ) {}

  /** Says nothing about the result: the caller must answer the same in every case. */
  async execute(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    // An account without a password must be activated instead, which includes accepting the terms.
    if (!user?.passwordHash || user.status === UserStatus.Deleted) return;

    const link = await this.links.create(user.id, PasswordTokenPurpose.Reset);
    await this.emailSender.send({
      to: user.email,
      subject: 'Recupera tu contraseña de Kinesia',
      text: [
        `Hola, ${user.firstName}:`,
        'Para definir una contraseña nueva, abre este enlace. Vence en 1 hora y solo sirve una vez:',
        link,
        'Si no lo pediste, ignora este mensaje: tu contraseña sigue igual.',
      ].join('\n\n'),
    });
  }
}
