import { randomUUID } from "node:crypto";
import {
  EntityNotFoundError,
  EntitySchema,
  FindOptionsSelect,
  FindOptionsWhere,
  ObjectLiteral,
  Repository,
} from "typeorm";

export function selectColumns<T extends ObjectLiteral>(
  entity: EntitySchema<T>,
): FindOptionsSelect<T> {
  return Object.fromEntries(
    Object.keys(entity.options.columns).map((key) => [key, true]),
  ) as FindOptionsSelect<T>;
}

export async function insertRow<T extends ObjectLiteral & { id: string }>(
  repo: Repository<T>,
  data: Omit<Partial<T>, "id">,
): Promise<T> {
  const row = { ...data, id: randomUUID() } as Parameters<
    Repository<T>["insert"]
  >[0];
  const result = await repo
    .createQueryBuilder()
    .insert()
    .values(row)
    .returning("*")
    .execute();
  return result.raw[0] as T;
}

export async function updateRow<T extends ObjectLiteral>(
  repo: Repository<T>,
  where: FindOptionsWhere<T>,
  data: Parameters<Repository<T>["update"]>[1],
): Promise<T> {
  if (Object.values(data).every((value) => value === undefined))
    return repo.findOneByOrFail(where);
  const result = await repo
    .createQueryBuilder()
    .update()
    .set(data)
    .where(where)
    .returning("*")
    .execute();
  if (!result.affected) throw new EntityNotFoundError(repo.target, where);
  return result.raw[0] as T;
}

export async function countByGroup<
  T extends ObjectLiteral,
  K extends keyof T & string,
>(
  repo: Repository<T>,
  field: K,
  where: FindOptionsWhere<T>,
): Promise<Array<Pick<T, K> & { count: number }>> {
  if (!repo.metadata.findColumnWithPropertyName(field))
    throw new Error("Invalid group column");
  return repo
    .createQueryBuilder("record")
    .select(`record.${field}`, field)
    .addSelect("COUNT(*)::int", "count")
    .where(where)
    .groupBy(`record.${field}`)
    .getRawMany<Pick<T, K> & { count: number }>();
}
