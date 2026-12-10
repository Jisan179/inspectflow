import { MigrationInterface, QueryRunner } from "typeorm";

export class QaWorkspace1796760000000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query('ALTER TABLE "Ticket" ADD COLUMN "priority" text NOT NULL DEFAULT \'NORMAL\' CHECK ("priority" IN (\'LOW\', \'NORMAL\', \'HIGH\', \'URGENT\'))');
    await db.query('CREATE INDEX "Ticket_reporter_recent_idx" ON "Ticket" ("reporterId", "updatedAt" DESC)');
    await db.query('CREATE INDEX "Ticket_project_queue_idx" ON "Ticket" ("projectId", "priority", "createdAt" DESC)');
    await db.query('CREATE TABLE "QaWidget" ("projectId" text PRIMARY KEY REFERENCES "Project" ON DELETE CASCADE, "settings" jsonb NOT NULL)');
    await db.query('CREATE TABLE "QaNotificationRead" ("userId" text REFERENCES "User" ON DELETE CASCADE, "activityId" text REFERENCES "ActivityLog" ON DELETE CASCADE, PRIMARY KEY ("userId", "activityId"))');
    await db.query('CREATE TABLE "QaRun" ("id" text PRIMARY KEY, "projectId" text NOT NULL REFERENCES "Project" ON DELETE CASCADE, "buildId" text NOT NULL REFERENCES "Build" ON DELETE CASCADE, "name" text NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now())');
    await db.query('CREATE INDEX "QaRun_project_recent_idx" ON "QaRun" ("projectId", "createdAt" DESC)');
    await db.query('CREATE TABLE "QaCase" ("id" text PRIMARY KEY, "runId" text NOT NULL REFERENCES "QaRun" ON DELETE CASCADE, "title" text NOT NULL, "position" smallint NOT NULL, "result" text NOT NULL DEFAULT \'NOT_RUN\' CHECK ("result" IN (\'NOT_RUN\', \'PASS\', \'FAIL\', \'BLOCKED\')), "note" text NOT NULL DEFAULT \'\', "ticketId" text REFERENCES "Ticket" ON DELETE SET NULL, "updatedBy" text REFERENCES "User" ON DELETE SET NULL, UNIQUE ("runId", "position"))');
    await db.query('CREATE TABLE "QaScan" ("id" text PRIMARY KEY, "projectId" text NOT NULL REFERENCES "Project" ON DELETE CASCADE, "pages" integer NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now())');
    await db.query('CREATE INDEX "QaScan_project_recent_idx" ON "QaScan" ("projectId", "createdAt" DESC)');
    await db.query('CREATE TABLE "QaFinding" ("id" text PRIMARY KEY, "scanId" text NOT NULL REFERENCES "QaScan" ON DELETE CASCADE, "code" text NOT NULL, "path" text NOT NULL, "detail" text NOT NULL, "ticketId" text REFERENCES "Ticket" ON DELETE SET NULL)');
    await db.query('CREATE INDEX "QaFinding_scan_idx" ON "QaFinding" ("scanId")');
  }

  async down(db: QueryRunner) {
    await db.query('DROP TABLE "QaFinding", "QaScan", "QaCase", "QaRun", "QaNotificationRead", "QaWidget"');
    await db.query('DROP INDEX "Ticket_reporter_recent_idx"');
    await db.query('DROP INDEX "Ticket_project_queue_idx"');
    await db.query('ALTER TABLE "Ticket" DROP COLUMN "priority"');
  }
}
