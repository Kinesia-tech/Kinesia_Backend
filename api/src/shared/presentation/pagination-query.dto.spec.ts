import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { PaginationQueryDto } from './pagination-query.dto.js';

function parse(query: Record<string, string>) {
  const dto = plainToInstance(PaginationQueryDto, query);
  return { dto, errors: validateSync(dto) };
}

describe('PaginationQueryDto', () => {
  it('defaults to page 1 of 20', () => {
    const { dto, errors } = parse({});
    expect(errors).toEqual([]);
    expect(dto).toMatchObject({ page: 1, pageSize: 20 });
  });

  it('converts query strings to numbers', () => {
    const { dto, errors } = parse({ page: '3', pageSize: '100' });
    expect(errors).toEqual([]);
    expect(dto).toMatchObject({ page: 3, pageSize: 100 });
  });

  it.each([
    [{ pageSize: '101' }, 'pageSize'],
    [{ pageSize: '0' }, 'pageSize'],
    [{ page: '0' }, 'page'],
    [{ page: '1.5' }, 'page'],
  ])('rejects %j', (query, field) => {
    const { errors } = parse(query);
    expect(errors.map((error) => error.property)).toEqual([field]);
  });
});
