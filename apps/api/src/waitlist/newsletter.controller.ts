import { Body, Controller, HttpCode, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { NewsletterConfirmService } from "./newsletter-confirm.service.js";

/**
 * Public: the pages a mail links to post here. Only POST, so a scanner that opens the link in the
 * mail changes nothing.
 */
@Controller("newsletter")
export class NewsletterController {
  constructor(private readonly confirmService: NewsletterConfirmService) {}

  @Post("confirm")
  @HttpCode(200)
  confirm(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.confirmService.confirm(body, request.ip);
  }
}
