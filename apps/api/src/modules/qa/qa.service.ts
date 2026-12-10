import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Membership, ProjectRole } from "@/providers/database/entities";
import { DatabaseService } from "@/providers/database/database.service";
import { ActivityService } from "@/modules/activity/activity.service";
import { TicketsService } from "@/modules/tickets/tickets.service";
import { AuthUser } from "@/common/interfaces/auth-user.interface";
import { env } from "@/config";
import { inspectSite } from "./site-checks";
import { readWidgetSettings, WidgetSettings, widgetDefaults } from "./widget-settings";

const inbox = `
  SELECT a.id, a."createdAt", a."projectId", p.name AS "projectName", a."ticketId",
    b.id AS "buildId", COALESCE(t.title, b.name) AS title, n."activityId" IS NOT NULL AS read,
    CASE a.action
      WHEN 'ticket.updated' THEN 'ASSIGNMENT'
      WHEN 'ticket.commented' THEN 'COMMENT'
      WHEN 'ticket.status_changed' THEN 'RETEST'
      WHEN 'ticket.auto_resolved' THEN 'RETEST'
      ELSE 'BUILD'
    END AS kind
  FROM "ActivityLog" a JOIN "Membership" m ON m."projectId" = a."projectId" AND m."userId" = $1
  JOIN "Project" p ON p.id = a."projectId"
  LEFT JOIN "Ticket" t ON t.id = a."ticketId"
  LEFT JOIN "Build" b ON b.id = a.metadata->>'buildId' AND b."projectId" = p.id
  LEFT JOIN "QaNotificationRead" n ON n."userId" = $1 AND n."activityId" = a.id
  WHERE a."createdAt" >= now() - interval '90 days' AND a."actorId" IS DISTINCT FROM $1
    AND (
      (a.action = 'ticket.updated' AND t.id IS NOT NULL AND a.metadata->>'assigneeId' = $1 AND m.role <> 'TESTER_CLIENT')
      OR (a.action = 'ticket.commented' AND (t."reporterId" = $1 OR (m.role <> 'TESTER_CLIENT' AND t."assigneeId" = $1)))
      OR ((a.action = 'ticket.auto_resolved' OR (a.action = 'ticket.status_changed' AND a.metadata->>'to' = 'RESOLVED')) AND t."reporterId" = $1)
      OR (a.action IN ('build.approved', 'build.changes_requested', 'build.ready_for_review') AND b.id IS NOT NULL AND (m.role <> 'TESTER_CLIENT' OR b.status <> 'DRAFT'))
    )`;

@Injectable()
export class QaService {
  constructor(
    private readonly database: DatabaseService,
    private readonly activity: ActivityService,
    private readonly tickets: TicketsService,
  ) {}

  private get db() { return this.database.manager; }

  async triage(projectId: string, view: string, query: string, priority: string, page: number) {
    const params = [projectId, view, query, priority, (page - 1) * 20];
    const filter = `
      FROM "Ticket" t WHERE t."projectId" = $1
        AND ($2 = 'all' OR ($2 = 'new' AND t.status = 'OPEN')
          OR ($2 = 'unassigned' AND t."assigneeId" IS NULL AND t.status IN ('OPEN', 'IN_PROGRESS'))
          OR ($2 = 'duplicates' AND t."duplicateOfId" IS NOT NULL))
        AND ($3 = '' OR strpos(lower(t.title), lower($3)) > 0 OR 'IF-' || t.number = upper($3))
        AND ($4 = '' OR t.priority = $4)`;
    const [items, totals, counts, assignees] = await Promise.all([
      this.db.query(`SELECT t.id, t.number, t.title, t.priority, t.severity, t.status, t."createdAt", t."assigneeId",
        t."duplicateOfId", (SELECT u.name FROM "User" u WHERE u.id = t."assigneeId") AS assignee,
        CASE WHEN EXISTS (SELECT 1 FROM "Artifact" a WHERE a."ticketId" = t.id AND a.kind = 'SCREENSHOT') THEN 'Widget' ELSE 'Dashboard' END AS source
        ` + filter + ' ORDER BY t."createdAt" DESC, t.id LIMIT 20 OFFSET $5', params),
      this.db.query('SELECT count(*)::int AS total ' + filter, params.slice(0, 4)),
      this.db.query(`SELECT count(*)::int AS all, count(*) FILTER (WHERE status = 'OPEN')::int AS new,
        count(*) FILTER (WHERE "assigneeId" IS NULL AND status IN ('OPEN', 'IN_PROGRESS'))::int AS unassigned,
        count(*) FILTER (WHERE "duplicateOfId" IS NOT NULL)::int AS duplicates,
        count(*) FILTER (WHERE priority = 'URGENT' AND status IN ('OPEN', 'IN_PROGRESS'))::int AS urgent
        FROM "Ticket" WHERE "projectId" = $1`, [projectId]),
      this.db.query(`SELECT u.id, u.name FROM "Membership" m JOIN "User" u ON u.id = m."userId"
        WHERE m."projectId" = $1 AND m.role IN ('LEAD', 'DEVELOPER') ORDER BY u.name`, [projectId]),
    ]);
    return { items, total: totals[0].total, counts: counts[0], assignees };
  }

  async bulk(projectId: string, user: AuthUser, dto: { ids: string[]; assigneeId?: string | null; priority?: string }) {
    const { ids, assigneeId, priority } = dto;
    return this.database.source.transaction(async (tx) => {
      const rows = await tx.query(`SELECT id, priority, "assigneeId" FROM "Ticket"
        WHERE "projectId" = $1 AND id = ANY($2::text[]) ORDER BY id FOR UPDATE`, [projectId, ids]);
      if (rows.length !== ids.length) throw new NotFoundException("One or more selected tickets were not found");
      if (assigneeId && !(await tx.query(`SELECT 1 FROM "Membership" WHERE "projectId" = $1 AND "userId" = $2
        AND role IN ('LEAD', 'DEVELOPER') FOR SHARE`, [projectId, assigneeId])).length) {
        throw new BadRequestException("Assignee must be a project Lead or Developer");
      }
      let updated = 0;
      for (const row of rows) {
        const changedAssignee = assigneeId !== undefined && assigneeId !== row.assigneeId;
        const changedPriority = priority !== undefined && priority !== row.priority;
        if (!changedAssignee && !changedPriority) continue;
        await tx.query(`UPDATE "Ticket" SET "assigneeId" = $2, priority = $3, "updatedAt" = now() WHERE id = $1`,
          [row.id, changedAssignee ? assigneeId : row.assigneeId, changedPriority ? priority : row.priority]);
        await this.activity.log({ projectId, ticketId: row.id, actorId: user.id, action: "ticket.updated", metadata: {
          ...(changedAssignee ? { assigneeId } : {}),
          ...(changedPriority ? { priority: { from: row.priority, to: priority } } : {}),
        } }, tx);
        updated++;
      }
      return { updated };
    });
  }

  async reports(userId: string, view: string, projectId: string, page: number) {
    const params = [userId, view, projectId, (page - 1) * 20];
    const scope = `FROM "Ticket" t JOIN "Membership" m ON m."projectId" = t."projectId" AND m."userId" = $1
      JOIN "Project" p ON p.id = t."projectId"
      WHERE t."reporterId" = $1 AND ($3 = '' OR p.id = $3)`;
    const [items, totals, projects] = await Promise.all([
      this.db.query(`SELECT t.id, t.number, t.title, t.status, t."updatedAt", p.id AS "projectId", p.name AS "projectName",
        b.name AS "buildName", b.id AS "buildId", COALESCE(b."previewUrl", p."stagingUrl") AS "stagingUrl",
        m.role IN ('TESTER_CLIENT', 'LEAD') AS "canRetest"
        ` + scope.replace('WHERE t.', 'LEFT JOIN "Build" b ON b.id = t."buildId" WHERE t.') +
        ` AND ($2 = 'all' OR ($2 = 'retest' AND t.status = 'RESOLVED') OR ($2 = 'verified' AND t.status = 'VERIFIED'))
        ORDER BY t."updatedAt" DESC, t.id LIMIT 20 OFFSET $4`, params),
      this.db.query(`SELECT count(*)::int AS all,
        count(*) FILTER (WHERE t.status = 'RESOLVED')::int AS retest,
        count(*) FILTER (WHERE t.status = 'VERIFIED')::int AS verified ` +
        scope.replaceAll("$3", "$2"), [userId, projectId]),
      this.db.query(`SELECT p.id, p.name FROM "Membership" m JOIN "Project" p ON p.id = m."projectId"
        WHERE m."userId" = $1 ORDER BY p.name`, [userId]),
    ]);
    return { items, counts: totals[0], projects };
  }

  async notifications(userId: string, unread: boolean, kind: string, page: number) {
    const [items, counts] = await Promise.all([
      this.db.query(`SELECT * FROM (` + inbox + `) events WHERE ($2::boolean = false OR NOT read) AND ($3 = '' OR kind = $3)
       ORDER BY "createdAt" DESC, id LIMIT 20 OFFSET $4`, [userId, unread, kind, (page - 1) * 20]),
      this.db.query('SELECT count(*)::int AS all, count(*) FILTER (WHERE NOT read)::int AS unread FROM (' + inbox + ') events', [userId]),
    ]);
    return { items, counts: counts[0] };
  }

  async readNotifications(userId: string, id: string | null) {
    await this.db.query(`INSERT INTO "QaNotificationRead" ("userId", "activityId")
      SELECT $1, id FROM (` + inbox + `) events WHERE NOT read AND ($2::text IS NULL OR id = $2)
      ON CONFLICT DO NOTHING`, [userId, id]);
  }

  async getWidget(projectId: string) {
    return await readWidgetSettings(this.db, projectId) ?? widgetDefaults;
  }

  async saveWidget(projectId: string, settings: WidgetSettings) {
    await this.db.query(`INSERT INTO "QaWidget" ("projectId", settings) VALUES ($1, $2)
      ON CONFLICT ("projectId") DO UPDATE SET settings = excluded.settings`, [projectId, settings]);
    return settings;
  }

  async analytics(projectId: string, days: number, buildId: string, severity: string) {
    const params = [projectId, days, buildId, severity];
    const scoped = `WITH scope AS (
      SELECT t.* FROM "Ticket" t WHERE "projectId" = $1 AND ($3 = '' OR "buildId" = $3) AND ($4 = '' OR severity::text = $4)
    ), boundary AS (
      SELECT date_trunc('day', now()) - ($2::int - 1) * interval '1 day' AS start
    ), events AS (
      SELECT a."createdAt" AS date, t."buildId", a."ticketId", t."createdAt" AS opened,
        CASE WHEN a.action = 'ticket.auto_resolved' THEN 'resolved'
          WHEN a.metadata->>'to' = 'RESOLVED' THEN 'resolved'
          WHEN a.metadata->>'to' = 'VERIFIED' THEN 'verified'
          WHEN a.metadata->>'to' = 'OPEN' THEN 'reopened' END AS kind
      FROM "ActivityLog" a JOIN scope t ON t.id = a."ticketId", boundary
      WHERE a."createdAt" >= boundary.start AND a.action IN ('ticket.status_changed', 'ticket.auto_resolved')
      UNION ALL
      SELECT t."createdAt", t."buildId", t.id, t."createdAt", 'reported'
      FROM scope t, boundary WHERE t."createdAt" >= boundary.start
    ) `;
    const metrics = `count(*) FILTER (WHERE kind = 'reported')::int AS reported,
      count(*) FILTER (WHERE kind = 'resolved')::int AS resolved,
      count(*) FILTER (WHERE kind = 'verified')::int AS verified,
      count(*) FILTER (WHERE kind = 'reopened')::int AS reopened`;
    const [summary, series, builds, choices] = await Promise.all([
      this.db.query(scoped + `SELECT ` + metrics + `, round((percentile_cont(0.5) WITHIN GROUP
        (ORDER BY extract(epoch FROM (date - opened)) / 3600) FILTER (WHERE kind = 'resolved'))::numeric, 1)::float8 AS "medianHours"
        FROM events`, params),
      this.db.query(scoped + `SELECT to_char(d.date, 'YYYY-MM-DD') AS date, ` + metrics + `
        FROM generate_series((SELECT start FROM boundary), date_trunc('day', now()), interval '1 day') AS d(date)
        LEFT JOIN events e ON date_trunc('day', e.date) = d.date GROUP BY d.date ORDER BY d.date`, params),
      this.db.query(scoped + `SELECT COALESCE(b.name, 'No build assigned') AS name, ` + metrics + `
        FROM events e LEFT JOIN "Build" b ON b.id = e."buildId" GROUP BY b.id, b.name ORDER BY b.name NULLS LAST`, params),
      this.db.query('SELECT id, name FROM "Build" WHERE "projectId" = $1 ORDER BY "createdAt" DESC', [projectId]),
    ]);
    return { summary: summary[0], series, builds, choices };
  }

  async runs(projectId: string, membership: Membership, runId: string) {
    const tester = membership.role === ProjectRole.TESTER_CLIENT;
    const [items, builds] = await Promise.all([
      this.db.query(`SELECT r.*, b.name AS "buildName", count(c.id)::int AS total,
        count(c.id) FILTER (WHERE c.result = 'PASS')::int AS pass,
        count(c.id) FILTER (WHERE c.result = 'FAIL')::int AS fail,
        count(c.id) FILTER (WHERE c.result = 'BLOCKED')::int AS blocked
        FROM "QaRun" r JOIN "Build" b ON b.id = r."buildId" LEFT JOIN "QaCase" c ON c."runId" = r.id
        WHERE r."projectId" = $1 AND (NOT $2::boolean OR b.status <> 'DRAFT')
        GROUP BY r.id, b.id ORDER BY r."createdAt" DESC LIMIT 30`, [projectId, tester]),
      this.db.query(`SELECT id, name FROM "Build" WHERE "projectId" = $1 AND (NOT $2::boolean OR status <> 'DRAFT') ORDER BY "createdAt" DESC`, [projectId, tester]),
    ]);
    let selected = items.find((item: { id: string }) => item.id === runId);
    if (runId && !selected) throw new NotFoundException("Test run not found");
    selected ??= items[0];
    const cases = selected ? await this.db.query(`SELECT c.*, t.number AS "ticketNumber"
      FROM "QaCase" c LEFT JOIN "Ticket" t ON t.id = c."ticketId" AND (NOT $2::boolean OR t."reporterId" = $3)
      WHERE c."runId" = $1 ORDER BY c.position`, [selected.id, tester, membership.userId]) : [];
    return { items, builds, selected, cases: cases.map((item: { ticketNumber?: number; ticketId?: string }) => ({
      ...item, ...(item.ticketNumber == null ? { ticketId: null } : {}),
    })) };
  }

  async createRun(projectId: string, membership: Membership, dto: { name: string; buildId: string; cases?: string[]; playbookId?: string }) {
    const id = randomUUID();
    await this.database.source.transaction(async (tx) => {
      const [build] = await tx.query(`SELECT id FROM "Build" WHERE id = $1 AND "projectId" = $2
        AND (NOT $3::boolean OR status <> 'DRAFT') FOR SHARE`, [dto.buildId, projectId, membership.role === ProjectRole.TESTER_CLIENT]);
      if (!build) throw new NotFoundException("Build not found");
      let cases = dto.cases;
      if (dto.playbookId) {
        const [book]: { cases: string[] }[] = await tx.query('SELECT cases FROM "QaPlaybook" WHERE id = $1 AND "projectId" = $2 FOR SHARE', [dto.playbookId, projectId]);
        if (!book) throw new NotFoundException("QA playbook not found");
        cases = book.cases;
      }
      if (!cases?.length) throw new BadRequestException("At least one test case is required");
      await tx.query('INSERT INTO "QaRun" (id, "projectId", "buildId", name) VALUES ($1, $2, $3, $4)', [id, projectId, dto.buildId, dto.name]);
      for (const [position, title] of cases.entries()) {
        await tx.query('INSERT INTO "QaCase" (id, "runId", "position", title) VALUES ($1, $2, $3, $4)', [randomUUID(), id, position, title]);
      }
    });
    return { id };
  }

  async saveCase(projectId: string, runId: string, caseId: string, membership: Membership, dto: {
    result: string; note: string; ticketId?: string | null; createTicket?: boolean;
  }) {
    return this.database.source.transaction(async (tx) => {
      const tester = membership.role === ProjectRole.TESTER_CLIENT;
      const [c] = await tx.query(`SELECT c.*, r."buildId"
        FROM "QaCase" c JOIN "QaRun" r ON r.id = c."runId" JOIN "Build" b ON b.id = r."buildId"
        WHERE c.id = $1 AND r.id = $2 AND r."projectId" = $3 AND (NOT $4::boolean OR b.status <> 'DRAFT')
        FOR UPDATE OF c`, [caseId, runId, projectId, tester]);
      if (!c) throw new NotFoundException("Test case not found");
      let ticketId: string | null = c.ticketId;
      if (dto.ticketId !== undefined) {
        if (dto.ticketId && !(await tx.query(`SELECT 1 FROM "Ticket" WHERE id = $1 AND "projectId" = $2
          AND (NOT $3::boolean OR "reporterId" = $4) FOR KEY SHARE`, [dto.ticketId, projectId, tester, membership.userId])).length) {
          throw new NotFoundException("Ticket not found");
        }
        ticketId = dto.ticketId;
      }
      if (dto.createTicket && dto.result !== "FAIL") throw new BadRequestException("Only failed tests can create a ticket");
      if (dto.createTicket && !ticketId) {
        const ticket = await this.tickets.create({
          projectId, buildId: c.buildId, reporterId: membership.userId, source: "TEST_RUN",
          title: ("Failed test: " + c.title).slice(0, 190), description: dto.note || c.title,
        }, tx);
        ticketId = ticket.id;
      }
      await tx.query(`UPDATE "QaCase" SET result = $2, note = $3, "updatedBy" = $4, "ticketId" = $5 WHERE id = $1`,
        [caseId, dto.result, dto.note, membership.userId, ticketId]);
      return { saved: true };
    });
  }

  async scans(projectId: string, scanId: string) {
    const items = await this.db.query(`SELECT s.*, count(f.id)::int AS findings, count(f."ticketId")::int AS tickets
      FROM "QaScan" s LEFT JOIN "QaFinding" f ON f."scanId" = s.id WHERE s."projectId" = $1
      GROUP BY s.id ORDER BY s."createdAt" DESC LIMIT 30`, [projectId]);
    let selected = items.find((item: { id: string }) => item.id === scanId);
    if (scanId && !selected) throw new NotFoundException("Scan not found");
    selected ??= items[0];
    const findings = selected ? await this.db.query(`SELECT f.*, t.number AS "ticketNumber" FROM "QaFinding" f
      LEFT JOIN "Ticket" t ON t.id = f."ticketId" WHERE f."scanId" = $1 ORDER BY f.path, f.code, f.detail`, [selected.id]) : [];
    return { items, selected, findings };
  }

  async scan(projectId: string, paths: string[]) {
    const [project] = await this.db.query('SELECT "stagingUrl" FROM "Project" WHERE id = $1', [projectId]);
    if (!project) throw new NotFoundException("Project not found");
    const { pages, findings } = await inspectSite(env.QA_SCAN_ORIGIN, project.stagingUrl, paths);
    const id = randomUUID();
    await this.database.source.transaction(async (tx) => {
      await tx.query('INSERT INTO "QaScan" (id, "projectId", pages) VALUES ($1, $2, $3)', [id, projectId, pages]);
      for (const finding of findings) {
        await tx.query('INSERT INTO "QaFinding" (id, "scanId", code, path, detail) VALUES ($1, $2, $3, $4, $5)',
          [randomUUID(), id, finding.code, finding.path, finding.detail]);
      }
    });
    return { id };
  }

  async findingTicket(projectId: string, findingId: string, reporterId: string) {
    return this.database.source.transaction(async (tx) => {
      const [finding] = await tx.query(`SELECT f.* FROM "QaFinding" f JOIN "QaScan" s ON s.id = f."scanId"
        WHERE f.id = $1 AND s."projectId" = $2 FOR UPDATE OF f`, [findingId, projectId]);
      if (!finding) throw new NotFoundException("Finding not found");
      if (finding.ticketId) return { id: finding.ticketId };
      const ticket = await this.tickets.create({ projectId, reporterId, source: "SITE_CHECK",
        title: ("Site check: " + finding.detail).slice(0, 190),
        description: "Page: " + finding.path + "\n\nFinding: " + finding.detail,
      }, tx);
      await tx.query('UPDATE "QaFinding" SET "ticketId" = $2 WHERE id = $1', [findingId, ticket.id]);
      return { id: ticket.id };
    });
  }
}
