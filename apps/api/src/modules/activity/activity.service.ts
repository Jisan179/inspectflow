import { EntityManager } from "typeorm";
import { insertRow } from "@/providers/database/queries";
import { ActivityLogEntity } from "@/providers/database/entities";
import { Injectable } from "@nestjs/common";
import { DatabaseService } from "@/providers/database/database.service";

export interface ActivityInput {
  projectId: string;
  ticketId?: string | null;
  actorId?: string | null;
  action: string;
  metadata?: unknown;
}

/**
 * Writes the ticket activity history and the audit log (approvals, role
 * changes, key rotation). Pass a transaction client to make the log entry
 * commit or roll back together with the change it describes.
 */
@Injectable()
export class ActivityService {
  constructor(private readonly database: DatabaseService) {}

  log(input: ActivityInput, db: EntityManager = this.database.manager) {
    return insertRow(db.getRepository(ActivityLogEntity), {
      projectId: input.projectId,
      ticketId: input.ticketId ?? null,
      actorId: input.actorId ?? null,
      action: input.action,
      metadata: input.metadata,
    });
  }
}
