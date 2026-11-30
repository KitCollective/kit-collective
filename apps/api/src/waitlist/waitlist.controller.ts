import { Body, Controller, HttpCode, Post, Req } from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import { WaitlistService } from "./waitlist.service.js";

/** Public: the landing page posts here. No account, no cookie. */
@Controller("waitlist")
export class WaitlistController {
  constructor(private readonly waitlistService: WaitlistService) {}

  @Post()
  @HttpCode(204)
  signUp(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.waitlistService.signUp(body, request.ip);
  }
}
