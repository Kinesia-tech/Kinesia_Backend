export const ACCESS_TOKENS = Symbol('ACCESS_TOKENS');

export interface AccessTokenPort {
  sign(claims: { userId: string; platformRole: string }): Promise<string>;
  /** Resolves to null for a missing signature, a changed token or an expired one. */
  verify(token: string): Promise<{ userId: string } | null>;
}
