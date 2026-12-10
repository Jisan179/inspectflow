import { countByGroup } from "@/providers/database/queries";
import {
  ActivityLogEntity,
  AnnotationEntity,
  CapturedEventEntity,
  Ticket,
} from "@/providers/database/entities";
import { EntityManager, FindOptionsWhere, ILike, IsNull, Not } from "typeorm";
import { randomUUID } from "node:crypto";
import { In } from "typeorm";
import {
  insertRow,
  selectColumns,
  updateRow,
} from "@/providers/database/queries";
import {
  ArtifactEntity,
  BuildEntity,
  CommentEntity,
  MembershipEntity,
  ProjectEntity,
  TicketEntity,
} from "@/providers/database/entities";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AnnotationType,
  ArtifactKind,
  BuildStatus,
  ProjectRole,
  TicketSeverity,
  TicketStatus,
} from "@/providers/database/entities";
import { PageQuery, toPaging } from "@/common/utils/pagination";
import { SanitizedEvent } from "@/common/utils/sanitize";
import { AuthUser } from "@/common/interfaces/auth-user.interface";
import { DatabaseService } from "@/providers/database/database.service";
import { StorageService } from "@/providers/storage/storage.service";
import { ActivityService } from "@/modules/activity/activity.service";
import { ProjectAccessService } from "@/modules/access/project-access.service";
import {
  ChangeStatusDto,
  CommentDto,
  CreateTicketDto,
  DuplicateDto,
  LinkGitDto,
  ListTicketsDto,
  UpdateTicketDto,
} from "./dto/ticket.dto";
import { allowedTransitions, canTransition } from "./ticket-workflow";
import { matchRoutingRule, RoutingSource } from "@/modules/qa/catalog.service";

const { DEVELOPER, LEAD, TESTER_CLIENT } = ProjectRole;

/** Data needed to create a ticket, from the dashboard or from the widget. */
export interface NewTicketInput {
  projectId: string;
  source?: RoutingSource;
  reporterId: string;
  title: string;
  description: string;
  severity?: TicketSeverity;
  buildId?: string | null;
  pageUrl?: string | null;
  viewport?: string | null;
  userAgent?: string | null;
  events?: SanitizedEvent[];
  annotations?: { type: AnnotationType; shapeJson: unknown }[];
  artifact?: { storageKey: string; mimeType: string; sizeBytes: number };
}

@Injectable()
export class TicketsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: ProjectAccessService,
    private readonly activity: ActivityService,
    private readonly storage: StorageService,
  ) {}

  // ---------------- create ----------------

  /**
   * Creates a ticket with its evidence in one transaction. The per-project
   * ticket number comes from an incrementing counter on the project row, which
   * is locked by the update so two reports cannot get the same number.
   */
  async create(input: NewTicketInput, manager?: EntityManager) {
    const buildId = await this.resolveBuildId(input.projectId, input.buildId);
    const create = async (tx: EntityManager) => {
      const counter = await tx
        .getRepository(ProjectEntity)
        .createQueryBuilder()
        .update()
        .set({ nextTicketNo: () => '"nextTicketNo" + 1' })
        .where({ id: input.projectId })
        .returning("nextTicketNo")
        .execute();
      if (!counter.affected) throw new NotFoundException("Project not found");
      const { nextTicketNo } = counter.raw[0] as { nextTicketNo: number };
      const severity = input.severity ?? TicketSeverity.MEDIUM;
      const rule = await matchRoutingRule(tx, input.projectId, input.source ?? "DASHBOARD", severity);
      const ticket = await insertRow(tx.getRepository(TicketEntity), {
        projectId: input.projectId,
        number: nextTicketNo - 1,
        buildId,
        reporterId: input.reporterId,
        title: input.title.trim(),
        description: input.description.trim(),
        severity,
        ...(rule?.assigneeId ? { assigneeId: rule.assigneeId } : {}),
        ...(rule?.priority ? { priority: rule.priority } : {}),
        pageUrl: input.pageUrl,
        viewport: input.viewport,
        userAgent: input.userAgent,
      });
      if (input.events?.length) {
        await tx.insert(
          CapturedEventEntity,
          input.events.map((event) => ({
            id: randomUUID(),
            ticketId: ticket.id,
            ...event,
          })),
        );
      }
      if (input.annotations?.length) {
        const first = Date.now();
        const annotations = tx.getRepository(AnnotationEntity);
        for (const [index, annotation] of input.annotations.entries()) {
          await insertRow(annotations, {
            ...annotation,
            ticketId: ticket.id,
            createdAt: new Date(first + index),
          });
        }
      }
      if (input.artifact) {
        await insertRow(tx.getRepository(ArtifactEntity), {
          ticketId: ticket.id,
          kind: ArtifactKind.SCREENSHOT,
          ...input.artifact,
        });
      }
      await this.activity.log(
        {
          projectId: input.projectId,
          ticketId: ticket.id,
          actorId: input.reporterId,
          action: "ticket.created",
          metadata: { severity: ticket.severity },
        },
        tx,
      );
      if (rule) {
        await tx.query('UPDATE "QaRoutingRule" SET matches = matches + 1 WHERE id = $1', [rule.id]);
        await this.activity.log({
          projectId: input.projectId, ticketId: ticket.id, action: "ticket.updated",
          metadata: { routingRule: rule.name, ...(rule.assigneeId ? { assigneeId: rule.assigneeId } : {}), ...(rule.priority ? { priority: rule.priority } : {}) },
        }, tx);
      }
      return ticket;
    };
    return manager ? create(manager) : this.database.source.transaction(create);
  }

  /** Uses the given build, or the newest draft/in-review build of the project. */
  private async resolveBuildId(projectId: string, buildId?: string | null) {
    if (buildId) {
      const build = await this.database.manager
        .getRepository(BuildEntity)
        .findOne({ where: { id: buildId, projectId } });
      if (!build)
        throw new BadRequestException("buildId is not in this project");
      return build.id;
    }
    const latest = await this.database.manager
      .getRepository(BuildEntity)
      .findOne({
        where: {
          projectId,
          status: In([BuildStatus.DRAFT, BuildStatus.IN_REVIEW]),
        },
        order: { createdAt: "desc" },
      });
    return latest?.id ?? null;
  }

  createManual(projectId: string, user: AuthUser, dto: CreateTicketDto) {
    return this.create({ projectId, reporterId: user.id, ...dto });
  }

  // ---------------- list ----------------

  async list(
    projectId: string,
    user: AuthUser,
    role: ProjectRole,
    query: ListTicketsDto,
  ) {
    const filters: FindOptionsWhere<Ticket> = { projectId };
    // Testers only see the reports they submitted.
    if (role === TESTER_CLIENT) filters.reporterId = user.id;
    if (query.status) filters.status = query.status;
    if (query.severity) filters.severity = query.severity;
    if (query.priority) filters.priority = query.priority;
    if (query.duplicates === "true") filters.duplicateOfId = Not(IsNull());
    if (query.buildId) filters.buildId = query.buildId;
    if (query.assigneeId === "unassigned") filters.assigneeId = IsNull();
    else if (query.assigneeId === "me") filters.assigneeId = user.id;
    else if (query.assigneeId) filters.assigneeId = query.assigneeId;
    let where: FindOptionsWhere<Ticket> | FindOptionsWhere<Ticket>[] = filters;
    if (query.q) {
      const term = query.q.trim();
      const key = /^#?(?:if-)?(\d+)$/i.exec(term);
      const number = key ? Number(key[1]) : 0;
      const text = ILike("%" + term + "%");
      where = [
        { ...filters, title: text },
        { ...filters, description: text },
        ...(number > 0 && number <= 2147483647 ? [{ ...filters, number }] : []),
      ];
    }

    const { skip, take, page, limit } = toPaging(query);
    const orderBy = { [query.sort ?? "createdAt"]: query.order ?? "desc" };
    const [items, total] = await Promise.all([
      this.database.manager.getRepository(TicketEntity).find({
        skip,
        take,
        where: where,
        relations: { reporter: true, assignee: true, build: true },
        select: {
          ...selectColumns(TicketEntity),
          ...{
            reporter: { id: true, name: true },
            assignee: { id: true, name: true },
            build: { id: true, name: true, branch: true },
          },
        },
        order: orderBy,
      }),
      this.database.manager.getRepository(TicketEntity).countBy(where),
    ]);
    const comments = items.length
      ? await countByGroup(
          this.database.manager.getRepository(CommentEntity),
          "ticketId",
          { ticketId: In(items.map((item) => item.id)) },
        )
      : [];
    const counts = new Map(comments.map((row) => [row.ticketId, row.count]));
    return {
      items: items.map((item) => ({
        ...item,
        _count: { comments: counts.get(item.id) ?? 0 },
      })),
      total,
      page,
      limit,
    };
  }

  // ---------------- detail ----------------

  /** Loads a ticket and checks the caller may see it. Returns ticket + role. */
  private async loadForUser(ticketId: string, userId: string) {
    const ticket = await this.database.manager
      .getRepository(TicketEntity)
      .findOne({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException("Ticket not found");
    const membership = await this.access.requireMember(
      userId,
      ticket.projectId,
    );
    // Hide other people's tickets from testers (same 404 as a missing ticket).
    if (membership.role === TESTER_CLIENT && ticket.reporterId !== userId) {
      throw new NotFoundException("Ticket not found");
    }
    return { ticket, role: membership.role };
  }

  async getDetail(ticketId: string, user: AuthUser) {
    const { ticket, role } = await this.loadForUser(ticketId, user.id);
    const manager = this.database.manager;
    const [full, comments, annotations, storedFiles, activities, events] =
      await Promise.all([
        manager.getRepository(TicketEntity).findOneOrFail({
          where: { id: ticket.id },
          relations: {
            reporter: true,
            assignee: true,
            build: true,
            duplicateOf: true,
          },
          select: {
            ...selectColumns(TicketEntity),
            reporter: { id: true, name: true },
            assignee: { id: true, name: true },
            build: {
              id: true,
              name: true,
              branch: true,
              commitSha: true,
              status: true,
            },
            duplicateOf: { id: true, number: true, title: true },
          },
        }),
        manager.getRepository(CommentEntity).find({
          where: { ticketId },
          order: { createdAt: "ASC", id: "ASC" },
          relations: { author: true },
          select: {
            ...selectColumns(CommentEntity),
            author: { id: true, name: true },
          },
        }),
        manager.getRepository(AnnotationEntity).find({
          where: { ticketId },
          order: { createdAt: "ASC", id: "ASC" },
        }),
        manager.getRepository(ArtifactEntity).findBy({ ticketId }),
        manager.getRepository(ActivityLogEntity).find({
          where: { ticketId },
          order: { createdAt: "ASC", id: "ASC" },
          relations: { actor: true },
          select: {
            ...selectColumns(ActivityLogEntity),
            actor: { id: true, name: true },
          },
        }),
        role === TESTER_CLIENT
          ? []
          : manager.getRepository(CapturedEventEntity).find({
              where: { ticketId },
              order: { timestamp: "ASC", id: "ASC" },
            }),
      ]);

    const artifacts = await Promise.all(
      storedFiles.map(async (a) => ({
        id: a.id,
        kind: a.kind,
        mimeType: a.mimeType,
        sizeBytes: a.sizeBytes,
        url: await this.storage.signedUrl(a.storageKey),
      })),
    );
    return {
      ...full,
      artifacts,
      comments,
      annotations,
      activities,
      events,
      myRole: role,
      allowedTransitions: allowedTransitions(full.status, role),
    };
  }

  // ---------------- changes ----------------

  async update(ticketId: string, user: AuthUser, dto: UpdateTicketDto) {
    const { ticket } = await this.requireEngineer(ticketId, user.id);
    const data: Partial<
      Pick<
        Ticket,
        "title" | "description" | "severity" | "assigneeId" | "buildId"
      >
    > = {};
    const changes: Record<string, unknown> = {};

    if (dto.title !== undefined) data.title = dto.title.trim();
    if (dto.description !== undefined)
      data.description = dto.description.trim();
    if (dto.severity && dto.severity !== ticket.severity) {
      data.severity = dto.severity;
      changes.severity = { from: ticket.severity, to: dto.severity };
    }
    if (dto.assigneeId !== undefined) {
      if (dto.assigneeId) {
        const assignee = await this.database.manager
          .getRepository(MembershipEntity)
          .findOne({
            where: {
              ...{ userId: dto.assigneeId, projectId: ticket.projectId },
            },
          });
        if (!assignee || assignee.role === TESTER_CLIENT) {
          throw new BadRequestException(
            "Assignee must be a Developer or Lead of this project",
          );
        }
      }
      data.assigneeId = dto.assigneeId;
      changes.assigneeId = dto.assigneeId;
    }
    if (dto.buildId !== undefined) {
      if (dto.buildId) {
        const build = await this.database.manager
          .getRepository(BuildEntity)
          .findOne({ where: { id: dto.buildId, projectId: ticket.projectId } });
        if (!build)
          throw new BadRequestException("buildId is not in this project");
      }
      data.buildId = dto.buildId;
      changes.buildId = dto.buildId;
    }

    const updated = await updateRow(
      this.database.manager.getRepository(TicketEntity),
      { id: ticketId },
      data,
    );
    if (Object.keys(changes).length) {
      await this.activity.log({
        projectId: ticket.projectId,
        ticketId,
        actorId: user.id,
        action: "ticket.updated",
        metadata: changes as unknown,
      });
    }
    return updated;
  }

  async changeStatus(ticketId: string, user: AuthUser, dto: ChangeStatusDto) {
    const { ticket, role } = await this.loadForUser(ticketId, user.id);
    if (ticket.status === dto.status) {
      throw new BadRequestException(`Ticket is already ${ticket.status}`);
    }
    if (!canTransition(ticket.status, dto.status, role)) {
      throw new ForbiddenException(
        `A ${role} cannot move a ticket from ${ticket.status} to ${dto.status}`,
      );
    }
    return this.database.source.transaction(async (tx) => {
      const updated = await updateRow(
        tx.getRepository(TicketEntity),
        { id: ticketId },
        {
          status: dto.status,
          resolvedAt: dto.status === TicketStatus.RESOLVED ? new Date() : null,
        },
      );
      if (dto.note?.trim()) {
        await insertRow(tx.getRepository(CommentEntity), {
          ticketId,
          authorId: user.id,
          body: dto.note.trim(),
        });
      }
      await this.activity.log(
        {
          projectId: ticket.projectId,
          ticketId,
          actorId: user.id,
          action: "ticket.status_changed",
          metadata: { from: ticket.status, to: dto.status },
        },
        tx,
      );
      return updated;
    });
  }

  async linkGit(ticketId: string, user: AuthUser, dto: LinkGitDto) {
    const { ticket } = await this.requireEngineer(ticketId, user.id);
    if (dto.branch === undefined && dto.prNumber === undefined) {
      throw new BadRequestException(
        "Provide a branch or a pull request number",
      );
    }
    const updated = await updateRow(
      this.database.manager.getRepository(TicketEntity),
      { id: ticketId },
      { branch: dto.branch, prNumber: dto.prNumber },
    );
    await this.activity.log({
      projectId: ticket.projectId,
      ticketId,
      actorId: user.id,
      action: "ticket.git_linked",
      metadata: { branch: dto.branch ?? null, prNumber: dto.prNumber ?? null },
    });
    return updated;
  }

  async markDuplicate(ticketId: string, user: AuthUser, dto: DuplicateDto) {
    const { ticket } = await this.requireEngineer(ticketId, user.id);
    if (dto.duplicateOfId === ticketId) {
      throw new BadRequestException("A ticket cannot duplicate itself");
    }
    const original = await this.database.manager
      .getRepository(TicketEntity)
      .findOne({
        where: { id: dto.duplicateOfId, projectId: ticket.projectId },
      });
    if (!original) throw new BadRequestException("Original ticket not found");
    const updated = await updateRow(
      this.database.manager.getRepository(TicketEntity),
      { id: ticketId },
      { duplicateOfId: original.id },
    );
    await this.activity.log({
      projectId: ticket.projectId,
      ticketId,
      actorId: user.id,
      action: "ticket.marked_duplicate",
      metadata: { of: original.number },
    });
    return updated;
  }

  /** Lead only. Removes the ticket, its evidence rows and its stored screenshots. */
  async remove(ticketId: string, user: AuthUser) {
    const ticket = await this.database.manager
      .getRepository(TicketEntity)
      .findOne({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException("Ticket not found");
    await this.access.requireMember(user.id, ticket.projectId, [LEAD]);
    const artifacts = await this.database.manager
      .getRepository(ArtifactEntity)
      .find({ where: { ticketId }, select: { storageKey: true } });
    await this.database.manager
      .getRepository(TicketEntity)
      .delete({ id: ticketId });
    await Promise.all(artifacts.map((a) => this.storage.delete(a.storageKey)));
    // The ticket's own activity rows are gone, so keep a project-level record.
    await this.activity.log({
      projectId: ticket.projectId,
      actorId: user.id,
      action: "ticket.deleted",
      metadata: { number: ticket.number, title: ticket.title },
    });
    return { message: "Ticket deleted", deletedFiles: artifacts.length };
  }

  async listComments(ticketId: string, user: AuthUser, page: PageQuery) {
    await this.loadForUser(ticketId, user.id);
    const { skip, take, page: p, limit } = toPaging(page);
    const [items, total] = await Promise.all([
      this.database.manager.getRepository(CommentEntity).find({
        skip,
        take,
        where: { ticketId },
        relations: { author: true },
        select: {
          ...selectColumns(CommentEntity),
          ...{ author: { id: true, name: true } },
        },
        order: { createdAt: "asc" },
      }),
      this.database.manager.getRepository(CommentEntity).countBy({ ticketId }),
    ]);
    return { items, total, page: p, limit };
  }

  private async loadComment(commentId: string, userId: string) {
    const comment = await this.database.manager
      .getRepository(CommentEntity)
      .findOne({
        where: { id: commentId },
        relations: { ticket: true },
        select: {
          ...selectColumns(CommentEntity),
          ...{ ticket: { projectId: true } },
        },
      });
    if (!comment) throw new NotFoundException("Comment not found");
    // Same visibility rules as the ticket itself.
    await this.loadForUser(comment.ticketId, userId);
    return comment;
  }

  /** Only the author can edit a comment. */
  async updateComment(commentId: string, user: AuthUser, dto: CommentDto) {
    const comment = await this.loadComment(commentId, user.id);
    if (comment.authorId !== user.id) {
      throw new ForbiddenException("You can only edit your own comments");
    }
    return updateRow(
      this.database.manager.getRepository(CommentEntity),
      { id: commentId },
      { body: dto.body.trim() },
    ).then(({ id }) =>
      this.database.manager.getRepository(CommentEntity).findOneOrFail({
        ...{
          data: { body: dto.body.trim() },
          where: { id: commentId },
          relations: { author: true },
          select: {
            ...selectColumns(CommentEntity),
            ...{ author: { id: true, name: true } },
          },
        },
        where: { id },
      }),
    );
  }

  /** The author or a Project Lead can delete a comment. */
  async removeComment(commentId: string, user: AuthUser) {
    const comment = await this.loadComment(commentId, user.id);
    if (comment.authorId !== user.id) {
      const membership = await this.access.requireMember(
        user.id,
        comment.ticket!.projectId,
      );
      if (membership.role !== LEAD) {
        throw new ForbiddenException("You can only delete your own comments");
      }
    }
    await this.database.manager
      .getRepository(CommentEntity)
      .delete({ id: commentId });
    return { message: "Comment deleted" };
  }

  async addComment(ticketId: string, user: AuthUser, dto: CommentDto) {
    const { ticket } = await this.loadForUser(ticketId, user.id);
    const comment = await insertRow(
      this.database.manager.getRepository(CommentEntity),
      { ticketId, authorId: user.id, body: dto.body.trim() },
    ).then(({ id }) =>
      this.database.manager.getRepository(CommentEntity).findOneOrFail({
        ...{
          data: { ticketId, authorId: user.id, body: dto.body.trim() },
          relations: { author: true },
          select: {
            ...selectColumns(CommentEntity),
            ...{ author: { id: true, name: true } },
          },
        },
        where: { id },
      }),
    );
    await this.activity.log({
      projectId: ticket.projectId,
      ticketId,
      actorId: user.id,
      action: "ticket.commented",
    });
    return comment;
  }

  /** Visible ticket + caller must be a Developer or Lead of its project. */
  private async requireEngineer(ticketId: string, userId: string) {
    const ticket = await this.database.manager
      .getRepository(TicketEntity)
      .findOne({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException("Ticket not found");
    await this.access.requireMember(userId, ticket.projectId, [
      DEVELOPER,
      LEAD,
    ]);
    return { ticket };
  }
}
