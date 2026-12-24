import { describe, expect, it } from 'vitest';
import { createPage, toOffset } from './page.js';

describe('page', () => {
  it('computes the offset of a page', () => {
    expect(toOffset({ page: 1, pageSize: 20 })).toEqual({ skip: 0, take: 20 });
    expect(toOffset({ page: 3, pageSize: 25 })).toEqual({ skip: 50, take: 25 });
  });

  it('builds the list shape of INSTRUCTIONS §5', () => {
    expect(createPage(['a', 'b'], 42, { page: 2, pageSize: 2 })).toEqual({
      items: ['a', 'b'],
      page: 2,
      pageSize: 2,
      total: 42,
    });
  });
});
