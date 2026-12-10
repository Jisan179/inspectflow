import { EntitySchema } from "typeorm";

export const ProjectRole = {
  TESTER_CLIENT: "TESTER_CLIENT",
  DEVELOPER: "DEVELOPER",
  LEAD: "LEAD",
} as const;
export type ProjectRole = (typeof ProjectRole)[keyof typeof ProjectRole];

export const BuildStatus = {
  DRAFT: "DRAFT",
  IN_REVIEW: "IN_REVIEW",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
} as const;
export type BuildStatus = (typeof BuildStatus)[keyof typeof BuildStatus];

export const ApprovalDecision = {
  APPROVED: "APPROVED",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
} as const;
export type ApprovalDecision =
  (typeof ApprovalDecision)[keyof typeof ApprovalDecision];

export const TicketSeverity = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  BLOCKER: "BLOCKER",
} as const;
export type TicketSeverity =
  (typeof TicketSeverity)[keyof typeof TicketSeverity];

export const TicketPriority = { LOW: "LOW", NORMAL: "NORMAL", HIGH: "HIGH", URGENT: "URGENT" } as const;
export type TicketPriority = (typeof TicketPriority)[keyof typeof TicketPriority];

export const TicketStatus = {
  OPEN: "OPEN",
  IN_PROGRESS: "IN_PROGRESS",
  RESOLVED: "RESOLVED",
  VERIFIED: "VERIFIED",
} as const;
export type TicketStatus = (typeof TicketStatus)[keyof typeof TicketStatus];

export const AnnotationType = {
  ARROW: "ARROW",
  BOX: "BOX",
  BLUR: "BLUR",
} as const;
export type AnnotationType =
  (typeof AnnotationType)[keyof typeof AnnotationType];

export const ArtifactKind = {
  SCREENSHOT: "SCREENSHOT",
  ATTACHMENT: "ATTACHMENT",
} as const;
export type ArtifactKind = (typeof ArtifactKind)[keyof typeof ArtifactKind];

export const EventType = {
  CONSOLE: "CONSOLE",
  NETWORK: "NETWORK",
  ERROR: "ERROR",
} as const;
export type EventType = (typeof EventType)[keyof typeof EventType];

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
  memberships?: Membership[];
  reportedTickets?: Ticket[];
  assignedTickets?: Ticket[];
  comments?: Comment[];
  approvals?: BuildApproval[];
  refreshTokens?: RefreshToken[];
  activities?: ActivityLog[];
}

export interface Project {
  id: string;
  name: string;
  description: string | null;
  stagingUrl: string | null;
  apiKeyPrefix: string;
  apiKeyHash: string;
  allowedOrigins: string[];
  githubRepo: string | null;
  webhookSecret: string | null;
  nextTicketNo: number;
  createdAt: Date;
  memberships?: Membership[];
  builds?: Build[];
  tickets?: Ticket[];
  webhookDeliveries?: WebhookDelivery[];
  activities?: ActivityLog[];
}

export interface Membership {
  id: string;
  userId: string;
  projectId: string;
  role: ProjectRole;
  createdAt: Date;
  user?: User;
  project?: Project;
}

export interface Build {
  id: string;
  projectId: string;
  name: string;
  branch: string;
  commitSha: string;
  previewUrl: string | null;
  status: BuildStatus;
  createdAt: Date;
  project?: Project;
  tickets?: Ticket[];
  approvals?: BuildApproval[];
}

export interface BuildApproval {
  id: string;
  buildId: string;
  userId: string;
  decision: ApprovalDecision;
  note: string | null;
  commitSha: string;
  decidedAt: Date;
  build?: Build;
  user?: User;
}

export interface Ticket {
  id: string;
  projectId: string;
  number: number;
  buildId: string | null;
  reporterId: string;
  assigneeId: string | null;
  duplicateOfId: string | null;
  title: string;
  description: string;
  severity: TicketSeverity;
  priority: TicketPriority;
  status: TicketStatus;
  pageUrl: string | null;
  viewport: string | null;
  userAgent: string | null;
  branch: string | null;
  prNumber: number | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
  project?: Project;
  build?: Build | null;
  reporter?: User;
  assignee?: User | null;
  duplicateOf?: Ticket | null;
  duplicates?: Ticket[];
  annotations?: Annotation[];
  artifacts?: Artifact[];
  events?: CapturedEvent[];
  comments?: Comment[];
  activities?: ActivityLog[];
}

export interface Annotation {
  id: string;
  ticketId: string;
  type: AnnotationType;
  shapeJson: unknown;
  createdAt: Date;
  ticket?: Ticket;
}

export interface Artifact {
  id: string;
  ticketId: string;
  kind: ArtifactKind;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  ticket?: Ticket;
}

export interface CapturedEvent {
  id: string;
  ticketId: string;
  type: EventType;
  method: string | null;
  url: string | null;
  statusCode: number | null;
  durationMs: number | null;
  message: string | null;
  stack: string | null;
  timestamp: Date;
  ticket?: Ticket;
}

export interface Comment {
  id: string;
  ticketId: string;
  authorId: string;
  body: string;
  createdAt: Date;
  ticket?: Ticket;
  author?: User;
}

export interface WebhookDelivery {
  id: string;
  projectId: string;
  event: string;
  deliveryId: string;
  signatureValid: boolean;
  outcome: string | null;
  processedAt: Date;
  project?: Project;
}

export interface RefreshToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  user?: User;
}

export interface ActivityLog {
  id: string;
  projectId: string;
  ticketId: string | null;
  actorId: string | null;
  action: string;
  metadata: unknown | null;
  createdAt: Date;
  project?: Project;
  ticket?: Ticket | null;
  actor?: User | null;
}

export const UserEntity = new EntitySchema<User>({
  name: "User",
  tableName: "User",
  columns: {
    id: { type: "text", primary: true },
    name: { type: "text" },
    email: { type: "text", unique: true },
    passwordHash: { type: "text" },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    memberships: {
      target: "Membership",
      type: "one-to-many",
      inverseSide: "user",
    },
    reportedTickets: {
      target: "Ticket",
      type: "one-to-many",
      inverseSide: "reporter",
    },
    assignedTickets: {
      target: "Ticket",
      type: "one-to-many",
      inverseSide: "assignee",
    },
    comments: { target: "Comment", type: "one-to-many", inverseSide: "author" },
    approvals: {
      target: "BuildApproval",
      type: "one-to-many",
      inverseSide: "user",
    },
    refreshTokens: {
      target: "RefreshToken",
      type: "one-to-many",
      inverseSide: "user",
    },
    activities: {
      target: "ActivityLog",
      type: "one-to-many",
      inverseSide: "actor",
    },
  },
});

export const ProjectEntity = new EntitySchema<Project>({
  name: "Project",
  tableName: "Project",
  columns: {
    id: { type: "text", primary: true },
    name: { type: "text" },
    description: { type: "text", nullable: true },
    stagingUrl: { type: "text", nullable: true },
    apiKeyPrefix: { type: "text", unique: true },
    apiKeyHash: { type: "text" },
    allowedOrigins: {
      type: "text",
      array: true,
      default: () => "ARRAY[]::text[]",
    },
    githubRepo: { type: "text", nullable: true, unique: true },
    webhookSecret: { type: "text", nullable: true },
    nextTicketNo: { type: "integer", default: 1 },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    memberships: {
      target: "Membership",
      type: "one-to-many",
      inverseSide: "project",
    },
    builds: { target: "Build", type: "one-to-many", inverseSide: "project" },
    tickets: { target: "Ticket", type: "one-to-many", inverseSide: "project" },
    webhookDeliveries: {
      target: "WebhookDelivery",
      type: "one-to-many",
      inverseSide: "project",
    },
    activities: {
      target: "ActivityLog",
      type: "one-to-many",
      inverseSide: "project",
    },
  },
});

export const MembershipEntity = new EntitySchema<Membership>({
  name: "Membership",
  tableName: "Membership",
  columns: {
    id: { type: "text", primary: true },
    userId: { type: "text" },
    projectId: { type: "text" },
    role: { type: "enum", enum: ProjectRole, enumName: "ProjectRole" },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    user: {
      target: "User",
      type: "many-to-one",
      joinColumn: { name: "userId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
    project: {
      target: "Project",
      type: "many-to-one",
      joinColumn: { name: "projectId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
  },
  uniques: [{ columns: ["userId", "projectId"] }],
  indices: [{ columns: ["projectId"] }],
});

export const BuildEntity = new EntitySchema<Build>({
  name: "Build",
  tableName: "Build",
  columns: {
    id: { type: "text", primary: true },
    projectId: { type: "text" },
    name: { type: "text" },
    branch: { type: "text" },
    commitSha: { type: "text" },
    previewUrl: { type: "text", nullable: true },
    status: {
      type: "enum",
      enum: BuildStatus,
      enumName: "BuildStatus",
      default: BuildStatus.DRAFT,
    },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    project: {
      target: "Project",
      type: "many-to-one",
      joinColumn: { name: "projectId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
    tickets: { target: "Ticket", type: "one-to-many", inverseSide: "build" },
    approvals: {
      target: "BuildApproval",
      type: "one-to-many",
      inverseSide: "build",
    },
  },
  indices: [{ columns: ["projectId", "status"] }],
});

export const BuildApprovalEntity = new EntitySchema<BuildApproval>({
  name: "BuildApproval",
  tableName: "BuildApproval",
  columns: {
    id: { type: "text", primary: true },
    buildId: { type: "text" },
    userId: { type: "text" },
    decision: {
      type: "enum",
      enum: ApprovalDecision,
      enumName: "ApprovalDecision",
    },
    note: { type: "text", nullable: true },
    commitSha: { type: "text" },
    decidedAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    build: {
      target: "Build",
      type: "many-to-one",
      joinColumn: { name: "buildId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
    user: {
      target: "User",
      type: "many-to-one",
      joinColumn: { name: "userId" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
      nullable: false,
    },
  },
  indices: [{ columns: ["buildId"] }],
});

export const TicketEntity = new EntitySchema<Ticket>({
  name: "Ticket",
  tableName: "Ticket",
  columns: {
    id: { type: "text", primary: true },
    projectId: { type: "text" },
    number: { type: "integer" },
    buildId: { type: "text", nullable: true },
    reporterId: { type: "text" },
    assigneeId: { type: "text", nullable: true },
    duplicateOfId: { type: "text", nullable: true },
    title: { type: "text" },
    description: { type: "text" },
    priority: { type: "text", default: TicketPriority.NORMAL },
    severity: {
      type: "enum",
      enum: TicketSeverity,
      enumName: "TicketSeverity",
      default: TicketSeverity.MEDIUM,
    },
    status: {
      type: "enum",
      enum: TicketStatus,
      enumName: "TicketStatus",
      default: TicketStatus.OPEN,
    },
    pageUrl: { type: "text", nullable: true },
    viewport: { type: "text", nullable: true },
    userAgent: { type: "text", nullable: true },
    branch: { type: "text", nullable: true },
    prNumber: { type: "integer", nullable: true },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
    updatedAt: {
      type: "timestamp",
      precision: 3,
      updateDate: true,
      default: () => "CURRENT_TIMESTAMP",
    },
    resolvedAt: { type: "timestamp", nullable: true, precision: 3 },
  },
  relations: {
    project: {
      target: "Project",
      type: "many-to-one",
      joinColumn: { name: "projectId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
    build: {
      target: "Build",
      type: "many-to-one",
      joinColumn: { name: "buildId" },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
      nullable: true,
    },
    reporter: {
      target: "User",
      type: "many-to-one",
      joinColumn: { name: "reporterId" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
      nullable: false,
    },
    assignee: {
      target: "User",
      type: "many-to-one",
      joinColumn: { name: "assigneeId" },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
      nullable: true,
    },
    duplicateOf: {
      target: "Ticket",
      type: "many-to-one",
      joinColumn: { name: "duplicateOfId" },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
      nullable: true,
    },
    duplicates: {
      target: "Ticket",
      type: "one-to-many",
      inverseSide: "duplicateOf",
    },
    annotations: {
      target: "Annotation",
      type: "one-to-many",
      inverseSide: "ticket",
    },
    artifacts: {
      target: "Artifact",
      type: "one-to-many",
      inverseSide: "ticket",
    },
    events: {
      target: "CapturedEvent",
      type: "one-to-many",
      inverseSide: "ticket",
    },
    comments: { target: "Comment", type: "one-to-many", inverseSide: "ticket" },
    activities: {
      target: "ActivityLog",
      type: "one-to-many",
      inverseSide: "ticket",
    },
  },
  uniques: [{ columns: ["projectId", "number"] }],
  indices: [
    { columns: ["projectId", "status"] },
    { columns: ["projectId", "severity"] },
    { columns: ["buildId"] },
    { columns: ["assigneeId"] },
    { columns: ["projectId", "branch"] },
    { columns: ["projectId", "prNumber"] },
  ],
});

export const AnnotationEntity = new EntitySchema<Annotation>({
  name: "Annotation",
  tableName: "Annotation",
  columns: {
    id: { type: "text", primary: true },
    ticketId: { type: "text" },
    type: { type: "enum", enum: AnnotationType, enumName: "AnnotationType" },
    shapeJson: { type: "jsonb" },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    ticket: {
      target: "Ticket",
      type: "many-to-one",
      joinColumn: { name: "ticketId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
  },
  indices: [{ columns: ["ticketId"] }],
});

export const ArtifactEntity = new EntitySchema<Artifact>({
  name: "Artifact",
  tableName: "Artifact",
  columns: {
    id: { type: "text", primary: true },
    ticketId: { type: "text" },
    kind: { type: "enum", enum: ArtifactKind, enumName: "ArtifactKind" },
    storageKey: { type: "text", unique: true },
    mimeType: { type: "text" },
    sizeBytes: { type: "integer" },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    ticket: {
      target: "Ticket",
      type: "many-to-one",
      joinColumn: { name: "ticketId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
  },
  indices: [{ columns: ["ticketId"] }],
});

export const CapturedEventEntity = new EntitySchema<CapturedEvent>({
  name: "CapturedEvent",
  tableName: "CapturedEvent",
  columns: {
    id: { type: "text", primary: true },
    ticketId: { type: "text" },
    type: { type: "enum", enum: EventType, enumName: "EventType" },
    method: { type: "text", nullable: true },
    url: { type: "text", nullable: true },
    statusCode: { type: "integer", nullable: true },
    durationMs: { type: "integer", nullable: true },
    message: { type: "text", nullable: true },
    stack: { type: "text", nullable: true },
    timestamp: { type: "timestamp", precision: 3 },
  },
  relations: {
    ticket: {
      target: "Ticket",
      type: "many-to-one",
      joinColumn: { name: "ticketId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
  },
  indices: [{ columns: ["ticketId", "type"] }],
});

export const CommentEntity = new EntitySchema<Comment>({
  name: "Comment",
  tableName: "Comment",
  columns: {
    id: { type: "text", primary: true },
    ticketId: { type: "text" },
    authorId: { type: "text" },
    body: { type: "text" },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    ticket: {
      target: "Ticket",
      type: "many-to-one",
      joinColumn: { name: "ticketId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
    author: {
      target: "User",
      type: "many-to-one",
      joinColumn: { name: "authorId" },
      onDelete: "RESTRICT",
      onUpdate: "CASCADE",
      nullable: false,
    },
  },
  indices: [{ columns: ["ticketId"] }],
});

export const WebhookDeliveryEntity = new EntitySchema<WebhookDelivery>({
  name: "WebhookDelivery",
  tableName: "WebhookDelivery",
  columns: {
    id: { type: "text", primary: true },
    projectId: { type: "text" },
    event: { type: "text" },
    deliveryId: { type: "text", unique: true },
    signatureValid: { type: "boolean" },
    outcome: { type: "text", nullable: true },
    processedAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    project: {
      target: "Project",
      type: "many-to-one",
      joinColumn: { name: "projectId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
  },
  indices: [{ columns: ["projectId", "processedAt"] }],
});

export const RefreshTokenEntity = new EntitySchema<RefreshToken>({
  name: "RefreshToken",
  tableName: "RefreshToken",
  columns: {
    id: { type: "text", primary: true },
    userId: { type: "text" },
    tokenHash: { type: "text", unique: true },
    expiresAt: { type: "timestamp", precision: 3 },
    revokedAt: { type: "timestamp", nullable: true, precision: 3 },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    user: {
      target: "User",
      type: "many-to-one",
      joinColumn: { name: "userId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
  },
  indices: [{ columns: ["userId"] }],
});

export const ActivityLogEntity = new EntitySchema<ActivityLog>({
  name: "ActivityLog",
  tableName: "ActivityLog",
  columns: {
    id: { type: "text", primary: true },
    projectId: { type: "text" },
    ticketId: { type: "text", nullable: true },
    actorId: { type: "text", nullable: true },
    action: { type: "text" },
    metadata: { type: "jsonb", nullable: true },
    createdAt: {
      type: "timestamp",
      precision: 3,
      default: () => "CURRENT_TIMESTAMP",
    },
  },
  relations: {
    project: {
      target: "Project",
      type: "many-to-one",
      joinColumn: { name: "projectId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: false,
    },
    ticket: {
      target: "Ticket",
      type: "many-to-one",
      joinColumn: { name: "ticketId" },
      onDelete: "CASCADE",
      onUpdate: "CASCADE",
      nullable: true,
    },
    actor: {
      target: "User",
      type: "many-to-one",
      joinColumn: { name: "actorId" },
      onDelete: "SET NULL",
      onUpdate: "CASCADE",
      nullable: true,
    },
  },
  indices: [
    { columns: ["projectId", "createdAt"] },
    { columns: ["ticketId", "createdAt"] },
  ],
});

export const entities = [
  UserEntity,
  ProjectEntity,
  MembershipEntity,
  BuildEntity,
  BuildApprovalEntity,
  TicketEntity,
  AnnotationEntity,
  ArtifactEntity,
  CapturedEventEntity,
  CommentEntity,
  WebhookDeliveryEntity,
  RefreshTokenEntity,
  ActivityLogEntity,
];
