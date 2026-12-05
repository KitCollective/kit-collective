import { Module } from "@nestjs/common";
import { ConfirmationMailService } from "./confirmation-mail.service.js";
import { NewsletterController } from "./newsletter.controller.js";
import { NewsletterConfirmService } from "./newsletter-confirm.service.js";
import { WaitlistController } from "./waitlist.controller.js";
import { WaitlistService } from "./waitlist.service.js";

@Module({
  controllers: [WaitlistController, NewsletterController],
  providers: [WaitlistService, ConfirmationMailService, NewsletterConfirmService],
})
export class WaitlistModule {}
