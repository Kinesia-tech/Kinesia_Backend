import { describe, expect, it } from 'vitest';
import { ageOn, assertBirthDate } from './birth-date.js';

describe('ageOn', () => {
  it.each([
    ['the day before the birthday', '2026-12-22', 17],
    ['the birthday itself', '2026-12-23', 18],
    ['the day after', '2026-12-24', 18],
  ])('counts %s', (_case, today, age) => {
    expect(ageOn(today, '2008-12-23')).toBe(age);
  });

  it('counts a February 29 birthday from March 1 in other years', () => {
    expect(ageOn('2026-02-28', '2008-02-29')).toBe(17);
    expect(ageOn('2026-03-01', '2008-02-29')).toBe(18);
  });
});

describe('assertBirthDate', () => {
  const today = '2026-12-23';

  it('accepts today and a long life', () => {
    expect(() => assertBirthDate(today, today)).not.toThrow();
    expect(() => assertBirthDate(today, '1906-12-23')).not.toThrow();
  });

  it.each([
    ['2026-12-24', 'no puede ser futura'],
    ['2023-02-29', 'que exista'],
    ['1905-12-23', 'Revisa el año'],
  ])('rejects %s as a field error', (value, message) => {
    let error: unknown;
    try {
      assertBirthDate(today, value);
    } catch (caught) {
      error = caught;
    }
    expect(error).toMatchObject({
      kind: 'invalid',
      code: 'VALIDATION_ERROR',
      details: [
        {
          field: 'birthDate',
          messages: [expect.stringContaining(message) as string],
        },
      ],
    });
  });
});
