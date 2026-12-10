import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { EntityManager } from "typeorm";
import { DatabaseService } from "@/providers/database/database.service";
import { TicketPriority, TicketSeverity } from "@/providers/database/entities";
import { z } from "zod";

export const routingSources = ["ANY", "WIDGET", "DASHBOARD", "TEST_RUN", "SITE_CHECK"] as const;
export type RoutingSource = Exclude<(typeof routingSources)[number], "ANY">;
export const ruleSchema = z.object({
  name: z.string().trim().min(2).max(100),
  source: z.enum(routingSources),
  severity: z.enum(["ANY", "LOW", "MEDIUM", "HIGH", "BLOCKER"]),
  assigneeId: z.uuid().nullable(),
  priority: z.enum(TicketPriority).nullable(),
  enabled: z.boolean(),
}).refine((rule) => rule.assigneeId || rule.priority, "Choose an assignee or a priority");

export const playbookSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).default(""),
  cases: z.array(z.string().trim().min(2).max(150)).min(1).max(30),
});

type Rule = z.infer<typeof ruleSchema>;
type Playbook = z.infer<typeof playbookSchema>;

export async function matchRoutingRule(
  db: EntityManager, projectId: string, source: RoutingSource, severity: TicketSeverity,
) {
  const [rule]: { id: string; name: string; assigneeId: string | null; priority: TicketPriority | null }[] =
    await db.query(`SELECT r.id, r.name, m."userId" AS "assigneeId", r.priority
      FROM "QaRoutingRule" r LEFT JOIN "Membership" m ON m."projectId" = r."projectId"
        AND m."userId" = r."assigneeId" AND m.role IN ('LEAD', 'DEVELOPER')
      WHERE r."projectId" = $1 AND r.enabled AND r.source IN ('ANY', $2) AND r.severity IN ('ANY', $3)
        AND (m."userId" IS NOT NULL OR r.priority IS NOT NULL)
      ORDER BY (r.source = $2 AND r.severity = $3) DESC, (r.source = $2) DESC, (r.severity = $3) DESC
      LIMIT 1 FOR UPDATE OF r`, [projectId, source, severity]);
  return rule;
}

@Injectable()
export class QaCatalogService {
  constructor(private readonly database: DatabaseService) {}

  async rules(projectId: string) {
    const [rules, assignees] = await Promise.all([
      this.database.manager.query(`SELECT r.*, u.name AS "assigneeName" FROM "QaRoutingRule" r
        LEFT JOIN "Membership" m ON m."projectId" = r."projectId" AND m."userId" = r."assigneeId"
          AND m.role IN ('LEAD', 'DEVELOPER')
        LEFT JOIN "User" u ON u.id = m."userId"
        WHERE r."projectId" = $1 ORDER BY (r.source = 'ANY'), (r.severity = 'ANY'), r.name, r.id`, [projectId]),
      this.database.manager.query(`SELECT u.id, u.name FROM "Membership" m JOIN "User" u ON u.id = m."userId"
        WHERE m."projectId" = $1 AND m.role IN ('LEAD', 'DEVELOPER') ORDER BY u.name`, [projectId]),
    ]);
    return { rules, assignees };
  }

  async saveRule(projectId: string, id: string | null, rule: Rule) {
    try {
      return await this.database.source.transaction(async (tx) => {
        if (rule.assigneeId && !(await tx.query(`SELECT 1 FROM "Membership"
          WHERE "projectId" = $1 AND "userId" = $2 AND role IN ('LEAD', 'DEVELOPER') FOR SHARE`,
        [projectId, rule.assigneeId])).length) {
          throw new BadRequestException("Choose a current Lead or Developer from this project");
        }
        const values = [id ?? randomUUID(), projectId, rule.name, rule.source, rule.severity, rule.assigneeId, rule.priority, rule.enabled];
        if (id) {
          const rows = await tx.query(`WITH changed AS (UPDATE "QaRoutingRule" SET name=$3, source=$4, severity=$5,
            "assigneeId"=$6, priority=$7, enabled=$8 WHERE id=$1 AND "projectId"=$2 RETURNING id)
            SELECT id FROM changed`, values);
          if (!rows.length) throw new NotFoundException("Routing rule not found");
        } else {
          await tx.query(`INSERT INTO "QaRoutingRule" (id, "projectId", name, source, severity, "assigneeId", priority, enabled)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, values);
        }
        return { id: values[0] };
      });
    } catch (error) {
      if (typeof error === "object" && error && "code" in error && error.code === "23505") {
        throw new ConflictException("A rule already uses this source and severity. Edit that rule.");
      }
      throw error;
    }
  }

  async removeRule(projectId: string, id: string) {
    const rows = await this.database.manager.query(`WITH removed AS (DELETE FROM "QaRoutingRule"
      WHERE "projectId"=$1 AND id=$2 RETURNING id) SELECT id FROM removed`, [projectId, id]);
    if (!rows.length) throw new NotFoundException("Routing rule not found");
  }

  playbooks(projectId: string) {
    return this.database.manager.query(`SELECT id, name, description, cases, "updatedAt" FROM "QaPlaybook"
      WHERE "projectId"=$1 ORDER BY name, id`, [projectId]);
  }

  async savePlaybook(projectId: string, id: string | null, form: Playbook) {
    const values = [id ?? randomUUID(), projectId, form.name, form.description, form.cases];
    if (id) {
      const rows = await this.database.manager.query(`WITH changed AS (UPDATE "QaPlaybook" SET name=$3,
        description=$4, cases=$5, "updatedAt"=now() WHERE id=$1 AND "projectId"=$2 RETURNING id)
        SELECT id FROM changed`, values);
      if (!rows.length) throw new NotFoundException("QA playbook not found");
    } else {
      await this.database.manager.query(`INSERT INTO "QaPlaybook" (id, "projectId", name, description, cases)
        VALUES ($1, $2, $3, $4, $5)`, values);
    }
    return { id: values[0] };
  }

  async removePlaybook(projectId: string, id: string) {
    const rows = await this.database.manager.query(`WITH removed AS (DELETE FROM "QaPlaybook"
      WHERE "projectId"=$1 AND id=$2 RETURNING id) SELECT id FROM removed`, [projectId, id]);
    if (!rows.length) throw new NotFoundException("QA playbook not found");
  }
}
