import { adminFindQuerySchema } from "@kit/api-contract";
import { BadRequestException, Controller, Get, Query, UseGuards } from "@nestjs/common";
import { AdminAuthGuard } from "./admin-auth.guard.js";
import { AdminFindService } from "./admin-find.service.js";

/** `GET /v1/admin/find?q=`: Find (⌘K, ticket 51), Staff only. */
@Controller("admin/find")
@UseGuards(AdminAuthGuard)
export class AdminFindController {
  constructor(private readonly findService: AdminFindService) {}

  @Get()
  find(@Query() query: Record<string, string | string[] | undefined>) {
    const parsed = adminFindQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException("Find needs a term of 2 to 100 characters");
    }
    return this.findService.find(parsed.data);
  }
}
