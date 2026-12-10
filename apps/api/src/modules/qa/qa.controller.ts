import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { CurrentMembership, CurrentUser, ProjectRoles } from "@/common/decorators";
import { AuthUser } from "@/common/interfaces/auth-user.interface";
import { Membership, ProjectRole } from "@/providers/database/entities";
import { QaService } from "./qa.service";
import { widgetSettingsSchema } from "./widget-settings";
import { playbookSchema, QaCatalogService, ruleSchema } from "./catalog.service";

const { LEAD, DEVELOPER } = ProjectRole;
const pageInput = z.coerce.number().int().min(1).max(1000).default(1);
const priorityInput = z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]);
const optionalId = z.union([z.uuid(), z.literal("")]).default("");
const bulkInput = z.object({
  ids: z.array(z.uuid()).min(1).max(20).transform((ids) => [...new Set(ids)]),
  assigneeId: z.uuid().nullable().optional(),
  priority: priorityInput.optional(),
}).refine((input) => input.assigneeId !== undefined || input.priority !== undefined, "Select an assignee or priority");
const runInput = z.object({
  name: z.string().trim().min(2).max(100),
  buildId: z.uuid(),
  cases: z.array(z.string().trim().min(2).max(150)).min(1).max(30).optional(),
  playbookId: z.uuid().optional(),
}).refine((data) => !!data.cases !== !!data.playbookId, "Enter cases or choose a playbook");
const caseInput = z.object({
  result: z.enum(["NOT_RUN", "PASS", "FAIL", "BLOCKED"]),
  note: z.string().trim().max(2000).default(""),
  ticketId: z.uuid().nullable().optional(),
  createTicket: z.boolean().optional(),
});

function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new BadRequestException(result.error.issues.map((issue) =>
      (issue.path.length ? issue.path.join(".") + ": " : "") + issue.message));
  }
  return result.data;
}

@ApiTags("QA workspace")
@ApiBearerAuth()
@Controller()
export class QaController {
  constructor(private readonly qa: QaService, private readonly catalog: QaCatalogService) {}

  @Get("projects/:projectId/routing-rules")
  @ProjectRoles(LEAD, DEVELOPER)
  rules(@Param("projectId", ParseUUIDPipe) project: string) {
    return this.catalog.rules(project);
  }

  @Post("projects/:projectId/routing-rules")
  @ProjectRoles(LEAD)
  createRule(@Param("projectId", ParseUUIDPipe) project: string, @Body() raw: unknown) {
    return this.catalog.saveRule(project, null, validate(ruleSchema, raw));
  }

  @Patch("projects/:projectId/routing-rules/:id")
  @ProjectRoles(LEAD)
  editRule(@Param("projectId", ParseUUIDPipe) project: string, @Param("id", ParseUUIDPipe) id: string, @Body() raw: unknown) {
    return this.catalog.saveRule(project, id, validate(ruleSchema, raw));
  }

  @Delete("projects/:projectId/routing-rules/:id")
  @ProjectRoles(LEAD)
  @HttpCode(204)
  removeRule(@Param("projectId", ParseUUIDPipe) project: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.catalog.removeRule(project, id);
  }

  @Get("projects/:projectId/playbooks")
  playbooks(@Param("projectId", ParseUUIDPipe) project: string) {
    return this.catalog.playbooks(project);
  }

  @Post("projects/:projectId/playbooks")
  @ProjectRoles(LEAD, DEVELOPER)
  createPlaybook(@Param("projectId", ParseUUIDPipe) project: string, @Body() raw: unknown) {
    return this.catalog.savePlaybook(project, null, validate(playbookSchema, raw));
  }

  @Patch("projects/:projectId/playbooks/:id")
  @ProjectRoles(LEAD, DEVELOPER)
  editPlaybook(@Param("projectId", ParseUUIDPipe) project: string, @Param("id", ParseUUIDPipe) id: string, @Body() raw: unknown) {
    return this.catalog.savePlaybook(project, id, validate(playbookSchema, raw));
  }

  @Delete("projects/:projectId/playbooks/:id")
  @ProjectRoles(LEAD, DEVELOPER)
  @HttpCode(204)
  removePlaybook(@Param("projectId", ParseUUIDPipe) project: string, @Param("id", ParseUUIDPipe) id: string) {
    return this.catalog.removePlaybook(project, id);
  }

  @Get("projects/:projectId/triage")
  @ProjectRoles(LEAD, DEVELOPER)
  triage(@Param("projectId", ParseUUIDPipe) project: string, @Query() raw: unknown) {
    const q = validate(z.object({
      view: z.enum(["all", "new", "unassigned", "duplicates"]).default("all"),
      q: z.string().trim().max(100).default(""),
      priority: z.union([priorityInput, z.literal("")]).default(""),
      page: pageInput,
    }), raw);
    return this.qa.triage(project, q.view, q.q, q.priority, q.page);
  }

  @Patch("projects/:projectId/triage")
  @ProjectRoles(LEAD, DEVELOPER)
  bulk(@Param("projectId", ParseUUIDPipe) project: string, @CurrentUser() user: AuthUser, @Body() raw: unknown) {
    return this.qa.bulk(project, user, validate(bulkInput, raw));
  }

  @Get("me/reports")
  reports(@CurrentUser() user: AuthUser, @Query() raw: unknown) {
    const q = validate(z.object({
      view: z.enum(["all", "retest", "verified"]).default("all"),
      project: optionalId, page: pageInput,
    }), raw);
    return this.qa.reports(user.id, q.view, q.project, q.page);
  }

  @Get("me/notifications")
  notifications(@CurrentUser() user: AuthUser, @Query() raw: unknown) {
    const q = validate(z.object({
      unread: z.enum(["true", "false"]).default("false"),
      kind: z.enum(["", "ASSIGNMENT", "COMMENT", "RETEST", "BUILD"]).default(""),
      page: pageInput,
    }), raw);
    return this.qa.notifications(user.id, q.unread === "true", q.kind, q.page);
  }

  @Patch("me/notifications/read")
  async read(@CurrentUser() user: AuthUser, @Body() raw: unknown) {
    const { id } = validate(z.object({ id: z.uuid().nullable() }), raw);
    await this.qa.readNotifications(user.id, id);
    return { saved: true };
  }

  @Get("projects/:projectId/widget-studio")
  @ProjectRoles(LEAD)
  widget(@Param("projectId", ParseUUIDPipe) project: string) {
    return this.qa.getWidget(project);
  }

  @Patch("projects/:projectId/widget-studio")
  @ProjectRoles(LEAD)
  saveWidget(@Param("projectId", ParseUUIDPipe) project: string, @Body() raw: unknown) {
    return this.qa.saveWidget(project, validate(widgetSettingsSchema, raw));
  }

  @Get("projects/:projectId/qa-analytics")
  @ProjectRoles(LEAD, DEVELOPER)
  analytics(@Param("projectId", ParseUUIDPipe) project: string, @Query() raw: unknown) {
    const q = validate(z.object({
      days: z.coerce.number().int().min(7).max(90).default(30),
      build: optionalId,
      severity: z.enum(["", "LOW", "MEDIUM", "HIGH", "BLOCKER"]).default(""),
    }), raw);
    return this.qa.analytics(project, q.days, q.build, q.severity);
  }

  @Get("projects/:projectId/test-runs")
  runs(@Param("projectId", ParseUUIDPipe) project: string, @CurrentMembership() member: Membership, @Query("run") run?: string) {
    return this.qa.runs(project, member, validate(optionalId, run));
  }

  @Post("projects/:projectId/test-runs")
  createRun(@Param("projectId", ParseUUIDPipe) project: string, @CurrentMembership() member: Membership, @Body() raw: unknown) {
    return this.qa.createRun(project, member, validate(runInput, raw));
  }

  @Patch("projects/:projectId/test-runs/:runId/cases/:caseId")
  saveCase(
    @Param("projectId", ParseUUIDPipe) project: string,
    @Param("runId", ParseUUIDPipe) run: string,
    @Param("caseId", ParseUUIDPipe) caseId: string,
    @CurrentMembership() member: Membership,
    @Body() raw: unknown,
  ) {
    return this.qa.saveCase(project, run, caseId, member, validate(caseInput, raw));
  }

  @Get("projects/:projectId/site-checks")
  @ProjectRoles(LEAD, DEVELOPER)
  scans(@Param("projectId", ParseUUIDPipe) project: string, @Query("scan") scan?: string) {
    return this.qa.scans(project, validate(optionalId, scan));
  }

  @Post("projects/:projectId/site-checks")
  @ProjectRoles(LEAD, DEVELOPER)
  scan(@Param("projectId", ParseUUIDPipe) project: string, @Body() raw: unknown) {
    const { paths } = validate(z.object({ paths: z.array(z.string().trim().min(1).max(200)).min(1).max(5) }), raw);
    return this.qa.scan(project, paths);
  }

  @Post("projects/:projectId/site-checks/findings/:findingId/ticket")
  @ProjectRoles(LEAD, DEVELOPER)
  findingTicket(
    @Param("projectId", ParseUUIDPipe) project: string,
    @Param("findingId", ParseUUIDPipe) finding: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.qa.findingTicket(project, finding, user.id);
  }
}
