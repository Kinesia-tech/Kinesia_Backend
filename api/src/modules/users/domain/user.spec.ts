import { describe, expect, it } from 'vitest';
import { normalizeEmail } from './user.js';

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail('  Ana.Perez@Example.COM ')).toBe(
      'ana.perez@example.com',
    );
  });
});
