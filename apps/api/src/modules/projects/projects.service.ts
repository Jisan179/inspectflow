import { Not } from "typeorm";
import {
  countByGroup,
  insertRow,
  selectColumns,
  updateRow,
} from "@/providers/database/queries";
import {
  ActivityLogEntity,
  ArtifactEntity,
  BuildApprovalEntity,
  BuildEntity,
  MembershipEntity,
  ProjectEntity,
  TicketEntity,
  UserEntity,
  WebhookDeliveryEntity,
} from "@/providers/database/entities";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Project,
  ProjectRole,
  TicketStatus,
} from "@/providers/database/entities";
import { env } from "@/config";
import { generateWidgetKey, randomSecret } from "@/common/utils/crypto";
import { toPaging } from "@/common/utils/pagination";
import { DatabaseService } from "@/providers/database/database.service";
import { StorageService } from "@/providers/storage/storage.service";
import { ActivityService } from "@/modules/activity/activity.service";
import {
  AddMemberDto,
  ConnectGithubDto,
  CreateProjectDto,
  PageDto,
  UpdateMemberDto,
  UpdateProjectDto,
} from "./dto/project.dto";

/** Removes secrets before a project is returned to a client. */
export function toPublicProject(project: Project) {
  const { apiKeyHash: _hash, webhookSecret, ...rest } = project;
  return { ...rest, hasWebhookSecret: !!webhookSecret };
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly storage: StorageService,
    private readonly activity: ActivityService,
  ) {}

  /** The creator becomes Project Lead. The widget key is returned only once. */
  async create(userId: string, dto: CreateProjectDto) {
    const widget = generateWidgetKey();
    const project = await this.database.source.transaction(async (tx) => {
      const created = await insertRow(tx.getRepository(ProjectEntity), {
        name: dto.name.trim(),
        description: dto.description,
        stagingUrl: dto.stagingUrl,
        allowedOrigins: dto.allowedOrigins ?? [],
        apiKeyPrefix: widget.prefix,
        apiKeyHash: widget.hash,
      });
      await insertRow(tx.getRepository(MembershipEntity), {
        projectId: created.id,
        userId,
        role: ProjectRole.LEAD,
      });
      await this.activity.log(
        { projectId: created.id, actorId: userId, action: "project.created" },
        tx,
      );
      return created;
    });
    return {
      ...toPublicProject(project),
      myRole: ProjectRole.LEAD,
      widgetKey: widget.key,
    };
  }

  /**
   * Projects the user belongs to. Pagination is opt-in: without page/limit the
   * full list is returned as an array, with them an envelope with totals.
   */
  async listForUser(userId: string, page?: PageDto) {
    const paged = page?.page !== undefined || page?.limit !== undefined;
    const { skip, take, page: p, limit } = toPaging(page ?? {});
    const [memberships, total] = await Promise.all([
      this.database.manager
        .getRepository(MembershipEntity)
        .find({
          ...(paged ? { skip, take } : {}),
          where: { userId },
          relations: { project: true },
          order: { project: { createdAt: "desc" } },
        }),
      paged
        ? this.database.manager
            .getRepository(MembershipEntity)
            .countBy({ userId })
        : 0,
    ]);
    const items = memberships.map((m) => ({
      ...toPublicProject(m.project!),
      myRole: m.role,
    }));
    return paged ? { items, total, page: p, limit } : items;
  }

  async get(projectId: string, role: ProjectRole) {
    const project = await this.database.manager
      .getRepository(ProjectEntity)
      .findOneOrFail({ where: { id: projectId } });
    return { ...toPublicProject(project), myRole: role };
  }

  async update(projectId: string, actorId: string, dto: UpdateProjectDto) {
    const project = await updateRow(
      this.database.manager.getRepository(ProjectEntity),
      { id: projectId },
      {
        name: dto.name?.trim(),
        description: dto.description,
        stagingUrl: dto.stagingUrl,
        allowedOrigins: dto.allowedOrigins,
      },
    );
    await this.activity.log({
      projectId,
      actorId,
      action: "project.updated",
      metadata: { fields: Object.keys(dto) },
    });
    return toPublicProject(project);
  }

  /** Deletes the project, its database rows (cascade) and its stored files. */
  async remove(projectId: string, _actorId: string) {
    const artifacts = await this.database.manager
      .getRepository(ArtifactEntity)
      .find({ where: { ticket: { projectId } }, select: { storageKey: true } });
    await this.database.manager
      .getRepository(ProjectEntity)
      .delete({ id: projectId });
    await Promise.all(artifacts.map((a) => this.storage.delete(a.storageKey)));
    return { message: "Project deleted", deletedFiles: artifacts.length };
  }

  async rotateKey(projectId: string, actorId: string) {
    const widget = generateWidgetKey();
    await updateRow(
      this.database.manager.getRepository(ProjectEntity),
      { id: projectId },
      { apiKeyPrefix: widget.prefix, apiKeyHash: widget.hash },
    );
    await this.activity.log({
      projectId,
      actorId,
      action: "project.key_rotated",
    });
    return { widgetKey: widget.key };
  }

  // ---------------- members ----------------

  async listMembers(projectId: string, page?: PageDto) {
    const paged = page?.page !== undefined || page?.limit !== undefined;
    const { skip, take, page: p, limit } = toPaging(page ?? {});
    const [items, total] = await Promise.all([
      this.database.manager
        .getRepository(MembershipEntity)
        .find({
          ...(paged ? { skip, take } : {}),
          where: { projectId },
          relations: { user: true },
          select: {
            ...selectColumns(MembershipEntity),
            ...{ user: { id: true, name: true, email: true } },
          },
          order: { createdAt: "asc" },
        }),
      paged
        ? this.database.manager
            .getRepository(MembershipEntity)
            .countBy({ projectId })
        : 0,
    ]);
    return paged ? { items, total, page: p, limit } : items;
  }

  async getMember(projectId: string, membershipId: string) {
    const member = await this.database.manager
      .getRepository(MembershipEntity)
      .findOne({
        where: { id: membershipId, projectId },
        relations: { user: true },
        select: {
          ...selectColumns(MembershipEntity),
          ...{ user: { id: true, name: true, email: true } },
        },
      });
    if (!member) throw new NotFoundException("Member not found");
    return member;
  }

  async addMember(projectId: string, actorId: string, dto: AddMemberDto) {
    const user = await this.database.manager
      .getRepository(UserEntity)
      .findOne({ where: { email: dto.email } });
    if (!user) {
      throw new NotFoundException(
        "No registered user has this email. Ask them to sign up first.",
      );
    }
    const exists = await this.database.manager
      .getRepository(MembershipEntity)
      .findOne({ where: { ...{ userId: user.id, projectId } } });
    if (exists) throw new ConflictException("User is already a member");

    const member = await insertRow(
      this.database.manager.getRepository(MembershipEntity),
      { projectId, userId: user.id, role: dto.role },
    ).then(({ id }) =>
      this.database.manager
        .getRepository(MembershipEntity)
        .findOneOrFail({
          ...{
            data: { projectId, userId: user.id, role: dto.role },
            relations: { user: true },
            select: {
              ...selectColumns(MembershipEntity),
              ...{ user: { id: true, name: true, email: true } },
            },
          },
          where: { id },
        }),
    );
    await this.activity.log({
      projectId,
      actorId,
      action: "member.added",
      metadata: { userId: user.id, role: dto.role },
    });
    return member;
  }

  async updateMember(
    projectId: string,
    membershipId: string,
    actorId: string,
    dto: UpdateMemberDto,
  ) {
    const member = await this.findMember(projectId, membershipId);
    if (member.role === ProjectRole.LEAD && dto.role !== ProjectRole.LEAD) {
      await this.assertAnotherLead(projectId, membershipId);
    }
    const updated = await updateRow(
      this.database.manager.getRepository(MembershipEntity),
      { id: membershipId },
      { role: dto.role },
    ).then(({ id }) =>
      this.database.manager
        .getRepository(MembershipEntity)
        .findOneOrFail({
          ...{
            data: { role: dto.role },
            where: { id: membershipId },
            relations: { user: true },
            select: {
              ...selectColumns(MembershipEntity),
              ...{ user: { id: true, name: true, email: true } },
            },
          },
          where: { id },
        }),
    );
    await this.activity.log({
      projectId,
      actorId,
      action: "member.role_changed",
      metadata: { userId: member.userId, from: member.role, to: dto.role },
    });
    return updated;
  }

  async removeMember(projectId: string, membershipId: string, actorId: string) {
    const member = await this.findMember(projectId, membershipId);
    if (member.role === ProjectRole.LEAD) {
      await this.assertAnotherLead(projectId, membershipId);
    }
    await this.database.manager
      .getRepository(MembershipEntity)
      .delete({ id: membershipId });
    await this.activity.log({
      projectId,
      actorId,
      action: "member.removed",
      metadata: { userId: member.userId, role: member.role },
    });
    return { message: "Member removed" };
  }

  private async findMember(projectId: string, membershipId: string) {
    // projectId in the filter stops a Lead editing another project's member.
    const member = await this.database.manager
      .getRepository(MembershipEntity)
      .findOne({ where: { id: membershipId, projectId } });
    if (!member) throw new NotFoundException("Member not found");
    return member;
  }

  private async assertAnotherLead(projectId: string, excludingId: string) {
    const others = await this.database.manager
      .getRepository(MembershipEntity)
      .countBy({ projectId, role: ProjectRole.LEAD, id: Not(excludingId) });
    if (others === 0) {
      throw new BadRequestException("A project must keep at least one Lead");
    }
  }

  // ---------------- GitHub connection ----------------

  /** Stores the repository and webhook secret. The secret is echoed once. */
  async connectGithub(
    projectId: string,
    actorId: string,
    dto: ConnectGithubDto,
  ) {
    const repo = dto.githubRepo.toLowerCase();
    const taken = await this.database.manager
      .getRepository(ProjectEntity)
      .findOne({ where: { githubRepo: repo, id: Not(projectId) } });
    if (taken) {
      throw new ConflictException(
        "This repository is linked to another project",
      );
    }
    const current = await this.database.manager
      .getRepository(ProjectEntity)
      .findOneOrFail({ where: { id: projectId } });
    let secret = dto.webhookSecret;
    let generated: string | undefined;
    if (!secret && (dto.regenerateSecret || !current.webhookSecret)) {
      secret = generated = randomSecret(24);
    }
    await updateRow(
      this.database.manager.getRepository(ProjectEntity),
      { id: projectId },
      { githubRepo: repo, ...(secret ? { webhookSecret: secret } : {}) },
    );
    await this.activity.log({
      projectId,
      actorId,
      action: "github.connected",
      metadata: { repo },
    });
    return {
      githubRepo: repo,
      webhookUrl: `${env.PUBLIC_API_URL}/webhooks/github`,
      // Shown only when the server generated it; copy it into GitHub now.
      webhookSecret: generated ?? null,
    };
  }

  async listDeliveries(projectId: string, page: PageDto) {
    const { skip, take, page: p, limit } = toPaging(page);
    const [items, total] = await Promise.all([
      this.database.manager
        .getRepository(WebhookDeliveryEntity)
        .find({
          skip,
          take,
          where: { projectId },
          order: { processedAt: "desc" },
        }),
      this.database.manager
        .getRepository(WebhookDeliveryEntity)
        .countBy({ projectId }),
    ]);
    return { items, total, page: p, limit };
  }

  // ---------------- overview ----------------

  async overview(projectId: string) {
    const [byStatus, bySeverity, builds, approvals, activity] =
      await Promise.all([
        countByGroup(
          this.database.manager.getRepository(TicketEntity),
          "status",
          { projectId },
        ),
        countByGroup(
          this.database.manager.getRepository(TicketEntity),
          "severity",
          { projectId },
        ),
        countByGroup(
          this.database.manager.getRepository(BuildEntity),
          "status",
          { projectId },
        ),
        this.database.manager
          .getRepository(BuildApprovalEntity)
          .find({
            take: 10,
            where: { build: { projectId } },
            relations: { user: true, build: true },
            select: {
              ...selectColumns(BuildApprovalEntity),
              ...{ user: { name: true }, build: { name: true, branch: true } },
            },
            order: { decidedAt: "desc" },
          }),
        this.database.manager
          .getRepository(ActivityLogEntity)
          .find({
            take: 20,
            where: { projectId },
            relations: { actor: true },
            select: {
              ...selectColumns(ActivityLogEntity),
              ...{ actor: { name: true } },
            },
            order: { createdAt: "desc" },
          }),
      ]);
    const count = (rows: { count: number }[]) =>
      rows.reduce((n, r) => n + r.count, 0);
    return {
      tickets: {
        total: count(byStatus),
        open: byStatus.find((r) => r.status === TicketStatus.OPEN)?.count ?? 0,
        inProgress:
          byStatus.find((r) => r.status === TicketStatus.IN_PROGRESS)?.count ??
          0,
        resolved:
          byStatus.find((r) => r.status === TicketStatus.RESOLVED)?.count ?? 0,
        verified:
          byStatus.find((r) => r.status === TicketStatus.VERIFIED)?.count ?? 0,
        bySeverity: Object.fromEntries(
          bySeverity.map((r) => [r.severity, r.count]),
        ),
      },
      builds: Object.fromEntries(builds.map((r) => [r.status, r.count])),
      approvals,
      activity,
    };
  }
}
