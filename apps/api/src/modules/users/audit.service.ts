import { Injectable } from "@nestjs/common";
import type { StaffAuditSnapshot } from "@greenroots/shared";
import type { DrizzleTx } from "@/database/database.module";
import { staffAuditLogs } from "@/database/schemas";
import type { StaffAuditRecordInput } from "./users.interface";

@Injectable()
export class AuditService {
  toSnapshot(source: StaffAuditSnapshot): StaffAuditSnapshot {
    return {
      email: source.email,
      fullName: source.fullName,
      phone: source.phone,
      role: source.role,
      status: source.status,
    };
  }

  async recordStaffAudit(
    tx: DrizzleTx,
    input: StaffAuditRecordInput,
  ): Promise<void> {
    await tx.insert(staffAuditLogs).values({
      actorId: input.actorId,
      targetUserId: input.targetUserId,
      action: input.action,
      before: input.before,
      after: input.after,
    });
  }
}
