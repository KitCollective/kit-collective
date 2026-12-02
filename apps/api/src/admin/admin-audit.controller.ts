import { adminStaffAuditQuerySchema } from "@kit/api-contract";
import { BadRequestException, Controller, Get, Query, UseGuards } from "@nestjs/common";
import { StaffAuditService } from "../audit/staff-audit.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";

/** Read-only: the audit log has no route that changes it. */
@Controller("admin/audit")
@UseGuards(AdminAuthGuard)
export class AdminAuditController {
  constructor(private readonly staffAudit: StaffAuditService) {}

  @Get()
  list(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminStaffAuditQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Invalid audit query");
    }
    return this.staffAudit.list(parsed.data);
  }
}
