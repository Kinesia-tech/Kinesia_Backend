export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PageRequest {
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export function toOffset(request: PageRequest): { skip: number; take: number } {
  return {
    skip: (request.page - 1) * request.pageSize,
    take: request.pageSize,
  };
}

export function createPage<T>(
  items: T[],
  total: number,
  request: PageRequest,
): Page<T> {
  return { items, page: request.page, pageSize: request.pageSize, total };
}
