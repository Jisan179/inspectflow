import { createDataSource } from "../src/providers/database/data-source";

/** Apply migrations only to the isolated test database. */
export default async function globalSetup() {
  const url =
    process.env.TEST_DATABASE_URL ??
    "postgresql://inspectflow@127.0.0.1:5433/inspectflow_test";
  if (!new URL(url).pathname.endsWith("_test"))
    throw new Error(
      "TEST_DATABASE_URL must point to a database whose name ends in _test",
    );
  const source = createDataSource(url);
  await source.initialize();
  try {
    await source.runMigrations();
  } finally {
    await source.destroy();
  }
}
