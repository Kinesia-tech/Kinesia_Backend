export enum PasswordTokenPurpose {
  Reset = 'RESET',
  Activation = 'ACTIVATION',
}

export interface PasswordToken {
  id: string;
  userId: string;
  purpose: PasswordTokenPurpose;
  /** SHA-256 in hexadecimal. The token itself is never stored. */
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export type NewPasswordToken = Pick<
  PasswordToken,
  'userId' | 'purpose' | 'tokenHash' | 'expiresAt'
>;

const HOUR = 60 * 60 * 1000;
export const PASSWORD_TOKEN_TTL_MS: Record<PasswordTokenPurpose, number> = {
  [PasswordTokenPurpose.Reset]: HOUR,
  [PasswordTokenPurpose.Activation]: 7 * 24 * HOUR,
};

export function isPasswordTokenUsable(
  token: PasswordToken,
  purpose: PasswordTokenPurpose,
  now: Date,
): boolean {
  return (
    token.purpose === purpose && token.usedAt === null && token.expiresAt > now
  );
}
