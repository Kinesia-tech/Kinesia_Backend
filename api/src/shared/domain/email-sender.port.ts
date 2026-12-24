export const EMAIL_SENDER = Symbol('EMAIL_SENDER');

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface EmailSender {
  /**
   * Resolves to false when the email could not be sent, and never rejects:
   * a failed email does not undo the operation (INSTRUCTIONS §13).
   */
  send(message: EmailMessage): Promise<boolean>;
}
