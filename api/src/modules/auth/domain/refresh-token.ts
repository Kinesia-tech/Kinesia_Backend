export interface RefreshToken {
  id: string;
  userId: string;
  /** SHA-256 in hexadecimal. The token itself is never stored. */
  tokenHash: string;
  /** Shared by every rotation of one session. */
  familyId: string;
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export type NewRefreshToken = Pick<
  RefreshToken,
  'userId' | 'tokenHash' | 'familyId' | 'expiresAt'
>;
