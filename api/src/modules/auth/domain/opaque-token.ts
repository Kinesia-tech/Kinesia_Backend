import { createHash, randomBytes } from 'node:crypto';

export interface OpaqueToken {
  /** Handed to the user once and never stored. */
  value: string;
  hash: string;
}

export function hashToken(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function generateOpaqueToken(): OpaqueToken {
  const value = randomBytes(32).toString('base64url');
  return { value, hash: hashToken(value) };
}
