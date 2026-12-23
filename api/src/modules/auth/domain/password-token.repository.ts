import type { NewPasswordToken, PasswordToken } from './password-token.js';

export const PASSWORD_TOKEN_REPOSITORY = Symbol('PASSWORD_TOKEN_REPOSITORY');

export interface PasswordTokenRepository {
  create(token: NewPasswordToken): Promise<PasswordToken>;
  findByTokenHash(tokenHash: string): Promise<PasswordToken | null>;
  /** Marks every pending token of the user as used, whatever its purpose. */
  useAllOfUser(userId: string, at: Date): Promise<void>;
}
