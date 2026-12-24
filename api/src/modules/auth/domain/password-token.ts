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
