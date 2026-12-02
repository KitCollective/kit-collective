import { Module } from "@nestjs/common";
import { StaffAuditService } from "./staff-audit.js";

/** The Staff audit log. Writers call `recordStaffAction` in their own transaction. */
@Module({ providers: [StaffAuditService], exports: [StaffAuditService] })
export class AuditModule {}
