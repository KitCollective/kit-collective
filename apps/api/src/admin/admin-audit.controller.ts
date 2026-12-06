import { adminStaffAuditQuerySchema } from "@kit/api-contract";
import { BadRequestException, Controller, Get, Query, UseGuards } from "@nestjs/common";
import { StaffAuditService } from "../audit/staff-audit.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";

/** One or many values of a repeatable query parameter. */
function listOf(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

/** Read-only: the audit log has no route that changes it. */
@Controller("admin/audit")
@UseGuards(AdminAuthGuard)
export class AdminAuditController {
  constructor(private readonly staffAudit: StaffAuditService) {}

  @Get()
  list(@Query() query: Record<string, string | string[] | undefined>) {
    const { actorId, action, targetType, ...rest } = query;
    // A filter may be repeated: `action=offer.changed&action=report.closed`.
    const parsed = adminStaffAuditQuerySchema.safeParse({
      ...rest,
      actorId: listOf(actorId),
      action: listOf(action),
      targetType: listOf(targetType),
    });
    if (!parsed.success) {
      throw new BadRequestException("Invalid audit query");
    }
    return this.staffAudit.list(parsed.data);
  }
}
