import { MigrationInterface, QueryRunner } from "typeorm";

export class QaCatalog1796846400000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`CREATE TABLE "QaRoutingRule" (
      id text PRIMARY KEY,
      "projectId" text NOT NULL REFERENCES "Project" ON DELETE CASCADE,
      name text NOT NULL,
      source text NOT NULL CHECK (source IN ('ANY', 'WIDGET', 'DASHBOARD', 'TEST_RUN', 'SITE_CHECK')),
      severity text NOT NULL CHECK (severity IN ('ANY', 'LOW', 'MEDIUM', 'HIGH', 'BLOCKER')),
      "assigneeId" text REFERENCES "User" ON DELETE SET NULL,
      priority text CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
      enabled boolean NOT NULL DEFAULT true,
      matches integer NOT NULL DEFAULT 0,
      UNIQUE ("projectId", source, severity)
    )`);
    await db.query(`CREATE TABLE "QaPlaybook" (
      id text PRIMARY KEY,
      "projectId" text NOT NULL REFERENCES "Project" ON DELETE CASCADE,
      name text NOT NULL,
      description text NOT NULL DEFAULT '',
      cases text[] NOT NULL CHECK (cardinality(cases) BETWEEN 1 AND 30),
      "updatedAt" timestamptz NOT NULL DEFAULT now()
    )`);
    await db.query('CREATE INDEX "QaPlaybook_project_name_idx" ON "QaPlaybook" ("projectId", name)');
  }

  async down(db: QueryRunner) {
    await db.query('DROP TABLE "QaPlaybook", "QaRoutingRule"');
  }
}
