/** Part of a text for LIKE or ILIKE. % and _ are searched as written. */
export function toLikeTerm(search: string): string {
  return `%${search.replace(/[\\%_]/g, '\\$&')}%`;
}
