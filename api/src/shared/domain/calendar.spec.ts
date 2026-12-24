import { describe, expect, it } from 'vitest';
import { isCalendarDate, localDate } from './calendar.js';

describe('localDate', () => {
  it('uses Colombian time, not UTC', () => {
    expect(localDate(new Date('2026-12-24T04:59:59Z'))).toBe('2026-12-23');
    expect(localDate(new Date('2026-12-24T05:00:00Z'))).toBe('2026-12-24');
  });
});

describe('isCalendarDate', () => {
  it.each(['2024-02-29', '2000-12-31', '0001-01-01'])('accepts %s', (value) => {
    expect(isCalendarDate(value)).toBe(true);
  });

  it.each([
    '2023-02-29',
    '2023-13-01',
    '2023-00-10',
    '2023-04-31',
    '2023-4-3',
    '2023-04-03T00:00:00Z',
    '03/04/2023',
    '',
  ])('rejects %j', (value) => {
    expect(isCalendarDate(value)).toBe(false);
  });
});
