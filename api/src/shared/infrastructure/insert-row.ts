import type { DeepPartial, FindOptionsWhere, Repository } from 'typeorm';

type InsertValues<T extends object> = Parameters<Repository<T>['insert']>[0];

/**
 * Inserts and reads the row back, with its generated and null columns.
 * Never use `save` to create: it would overwrite a row if the values carried its id.
 */
export async function insertRow<T extends { id: string }>(
  rows: Repository<T>,
  values: DeepPartial<NoInfer<T>>,
): Promise<T> {
  const row = rows.create(values as DeepPartial<T>);
  await rows.insert(row as InsertValues<T>);
  return rows.findOneByOrFail({ id: row.id } as FindOptionsWhere<T>);
}
