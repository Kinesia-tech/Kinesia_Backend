import { describe, expect, it } from 'vitest';
import { generateOpaqueToken, hashToken } from './opaque-token.js';
import {
  isPasswordTokenUsable,
  type PasswordToken,
  PasswordTokenPurpose,
} from './password-token.js';
import { refreshTokenState } from './refresh-token.js';

const now = new Date('2026-12-23T12:00:00Z');
const at = (milliseconds: number) => new Date(now.getTime() + milliseconds);

describe('opaque tokens', () => {
  it('are random, URL safe and stored as SHA-256', () => {
    const first = generateOpaqueToken();
    expect(first.value).toMatch(/^[\w-]{43}$/);
    expect(first.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.hash).toBe(hashToken(first.value));
    expect(generateOpaqueToken().value).not.toBe(first.value);
  });
});

describe('refreshTokenState', () => {
  const token = { expiresAt: at(1000), rotatedAt: null, revokedAt: null };

  it.each([
    ['fresh', {}, 'usable'],
    ['expired', { expiresAt: now }, 'rejected'],
    ['revoked', { revokedAt: at(-1) }, 'rejected'],
    ['rotated exactly 10 s ago', { rotatedAt: at(-10_000) }, 'usable'],
    ['rotated over 10 s ago', { rotatedAt: at(-10_001) }, 'reused'],
    [
      'rotated and already revoked',
      { rotatedAt: at(-60_000), revokedAt: at(-1) },
      'rejected',
    ],
  ])('%s', (_case, change, state) => {
    expect(refreshTokenState({ ...token, ...change }, now)).toBe(state);
  });
});

describe('isPasswordTokenUsable', () => {
  const token = {
    purpose: PasswordTokenPurpose.Reset,
    usedAt: null,
    expiresAt: at(1),
  } as PasswordToken;
  const { Reset, Activation } = PasswordTokenPurpose;

  it('needs the right purpose, no previous use and time left', () => {
    expect(isPasswordTokenUsable(token, Reset, now)).toBe(true);
    expect(isPasswordTokenUsable(token, Activation, now)).toBe(false);
    expect(isPasswordTokenUsable({ ...token, usedAt: now }, Reset, now)).toBe(
      false,
    );
    expect(
      isPasswordTokenUsable({ ...token, expiresAt: now }, Reset, now),
    ).toBe(false);
  });
});
