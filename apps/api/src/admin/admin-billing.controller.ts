import { adminOfferChangeRequestSchema } from "@kit/api-contract";
import { BadRequestException, Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { BillingService } from "../billing/billing.service.js";
import { CurrentUser } from "../identity/current-user.decorator.js";
import type { JwtPayload } from "../identity/identity.service.js";
import { AdminAuthGuard } from "./admin-auth.guard.js";

@Controller("admin/billing")
@UseGuards(AdminAuthGuard)
export class AdminBillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get("offer")
  getOffer() {
    return this.billingService.getOffer();
  }

  /** The Offer place (ticket 50): the Offer, who changed each field last, what a change touches. */
  @Get("offer/overview")
  getOfferOverview() {
    return this.billingService.getAdminOffer();
  }

  @Patch("offer")
  updateOffer(@CurrentUser() actor: JwtPayload, @Body() body: unknown) {
    const parsed = adminOfferChangeRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("Invalid offer update");
    }
    return this.billingService.updateOffer(actor.sub, parsed.data);
  }
}
