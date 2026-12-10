import "reflect-metadata";
import { config } from "dotenv";
import { DataSource } from "typeorm";
import { entities } from "./entities";
import { InitialSchema1763100000000 } from "./initial-schema";
import { QaWorkspace1796760000000 } from "./qa-workspace";
import { QaCatalog1796846400000 } from "./qa-catalog";

config();

// The original database stores timezone-less timestamps as UTC values.
process.env.TZ = "UTC";

export function createDataSource(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is required");
  return new DataSource({
    type: "postgres",
    url,
    extra: { options: "-c timezone=UTC" },
    entities,
    migrations: [InitialSchema1763100000000, QaWorkspace1796760000000, QaCatalog1796846400000],
    migrationsTableName: "inspectflow_typeorm_migrations",
    synchronize: false,
    invalidWhereValuesBehavior: { null: "throw", undefined: "throw" },
  });
}
