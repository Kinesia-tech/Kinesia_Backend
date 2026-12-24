import { describe, expect, it, vi } from 'vitest';
import {
  createWithPublicCode,
  generatePublicCode,
  MAX_PUBLIC_CODE_ATTEMPTS,
  PublicCodeTakenError,
} from './public-code.js';

describe('generatePublicCode', () => {
  it.each(['KIN', 'INS', 'CLS'] as const)(
    'generates 1,000 %s codes without ambiguous characters',
    (prefix) => {
      const codes = Array.from({ length: 1000 }, () =>
        generatePublicCode(prefix),
      );
      for (const code of codes) {
        expect(code).toMatch(new RegExp(`^${prefix}-[2-9A-HJ-NP-Z]{6}$`));
      }
      // 32^6 combinations: more than a couple of repeats would mean a broken generator.
      expect(new Set(codes).size).toBeGreaterThan(997);
    },
  );
});

describe('createWithPublicCode', () => {
  it('tries another code after a collision', async () => {
    const tried: string[] = [];
    const result = await createWithPublicCode('KIN', (code) => {
      tried.push(code);
      return tried.length < 3
        ? Promise.reject(new PublicCodeTakenError(code))
        : Promise.resolve(code);
    });
    expect(tried).toHaveLength(3);
    expect(result).toBe(tried[2]);
  });

  it('gives up after the maximum number of attempts', async () => {
    const create = vi.fn((code: string) =>
      Promise.reject(new PublicCodeTakenError(code)),
    );
    await expect(createWithPublicCode('CLS', create)).rejects.toThrow(
      PublicCodeTakenError,
    );
    expect(create).toHaveBeenCalledTimes(MAX_PUBLIC_CODE_ATTEMPTS);
  });

  it('does not retry other errors', async () => {
    const create = vi.fn(() => Promise.reject(new Error('disk full')));
    await expect(createWithPublicCode('INS', create)).rejects.toThrow(
      'disk full',
    );
    expect(create).toHaveBeenCalledOnce();
  });
});
