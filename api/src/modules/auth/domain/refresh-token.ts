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

const SECOND = 1000;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * SECOND;
/** Two tabs may refresh at once with the same cookie. */
export const ROTATION_GRACE_MS = 10 * SECOND;

/**
 * - `usable`: exchange it for a new one.
 * - `reused`: already exchanged a while ago, so someone may have copied it.
 * - `rejected`: revoked or expired.
 */
export type RefreshTokenState = 'usable' | 'reused' | 'rejected';

export function refreshTokenState(
  token: Pick<RefreshToken, 'expiresAt' | 'rotatedAt' | 'revokedAt'>,
  now: Date,
): RefreshTokenState {
  if (token.revokedAt) return 'rejected';
  if (
    token.rotatedAt &&
    now.getTime() - token.rotatedAt.getTime() > ROTATION_GRACE_MS
  ) {
    return 'reused';
  }
  return token.expiresAt > now ? 'usable' : 'rejected';
}
