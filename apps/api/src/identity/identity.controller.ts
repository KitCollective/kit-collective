import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { CurrentUser } from "./current-user.decorator.js";
import { IdentityService, type JwtPayload } from "./identity.service.js";
import { JwtAuthGuard } from "./jwt-auth.guard.js";
import { requestAttribution } from "./request-headers.js";

@Controller()
export class IdentityController {
  constructor(private readonly identityService: IdentityService) {}

  @Post("identity/register")
  register(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.identityService.register(body, requestAttribution(request));
  }

  @Post("identity/login")
  @HttpCode(200)
  login(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.identityService.login(body, requestAttribution(request));
  }

  @Post("identity/code")
  @HttpCode(200)
  requestCode(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.identityService.requestCode(body, requestAttribution(request));
  }

  @Post("identity/code/verify")
  @HttpCode(200)
  verifyCode(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.identityService.verifyCode(body, requestAttribution(request));
  }

  @Post("identity/social")
  @HttpCode(200)
  socialLogin(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.identityService.socialLogin(body, requestAttribution(request));
  }

  @Post("identity/verify")
  @HttpCode(200)
  verifyEmail(@Body() body: unknown) {
    return this.identityService.verifyEmail(body);
  }

  @Post("identity/password-reset")
  @HttpCode(200)
  requestPasswordReset(@Body() body: unknown, @Req() request: FastifyRequest) {
    return this.identityService.requestPasswordReset(body, requestAttribution(request));
  }

  @Post("identity/password-reset/complete")
  @HttpCode(200)
  completePasswordReset(@Body() body: unknown) {
    return this.identityService.completePasswordReset(body);
  }

  @Get("identity/me")
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: JwtPayload) {
    return this.identityService.getMe(user.sub);
  }

  @Get("identity/prefs")
  @UseGuards(JwtAuthGuard)
  getPrefs(@CurrentUser() user: JwtPayload) {
    return this.identityService.getPrefs(user.sub);
  }

  @Patch("identity/prefs")
  @UseGuards(JwtAuthGuard)
  updatePrefs(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.identityService.updatePrefs(user.sub, body);
  }

  @Get("identity/notification-prefs")
  @UseGuards(JwtAuthGuard)
  getNotificationPrefs(@CurrentUser() user: JwtPayload) {
    return this.identityService.getNotificationPrefs(user.sub);
  }

  @Patch("identity/notification-prefs")
  @UseGuards(JwtAuthGuard)
  updateNotificationPrefs(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.identityService.updateNotificationPrefs(user.sub, body);
  }

  @Get("identity/cookie-consent")
  @UseGuards(JwtAuthGuard)
  getCookieConsent(@CurrentUser() user: JwtPayload) {
    return this.identityService.getCookieConsent(user.sub);
  }

  @Patch("identity/cookie-consent")
  @UseGuards(JwtAuthGuard)
  updateCookieConsent(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.identityService.updateCookieConsent(user.sub, body);
  }

  @Get("identity/export")
  @UseGuards(JwtAuthGuard)
  exportAccount(@CurrentUser() user: JwtPayload) {
    return this.identityService.exportAccountData(user.sub);
  }

  @Get("identity/handle-availability")
  @UseGuards(JwtAuthGuard)
  handleAvailability(@CurrentUser() user: JwtPayload, @Query() query: unknown) {
    return this.identityService.getHandleAvailability(user.sub, query);
  }

  @Patch("identity/me")
  @UseGuards(JwtAuthGuard)
  updateProfile(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.identityService.updateProfile(user.sub, body);
  }

  @Patch("identity/account")
  @UseGuards(JwtAuthGuard)
  updateAccount(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.identityService.updateAccount(user.sub, body);
  }

  @Post("identity/password")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  changePassword(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.identityService.changePassword(user.sub, body);
  }

  @Post("identity/email/code")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  requestEmailChange(
    @CurrentUser() user: JwtPayload,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ) {
    return this.identityService.requestEmailChange(user.sub, body, requestAttribution(request));
  }

  @Post("identity/email/verify")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  confirmEmailChange(
    @CurrentUser() user: JwtPayload,
    @Body() body: unknown,
    @Req() request: FastifyRequest,
  ) {
    return this.identityService.confirmEmailChange(user.sub, body, requestAttribution(request));
  }

  @Get("identity/auth-events")
  @UseGuards(JwtAuthGuard)
  listAuthEvents(@CurrentUser() user: JwtPayload) {
    return this.identityService.listOwnAuthEvents(user.sub);
  }

  @Post("identity/sessions/revoke-all")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  revokeAllSessions(@CurrentUser() user: JwtPayload) {
    return this.identityService.revokeAllSessions(user.sub);
  }

  @Get("identity/blocks")
  @UseGuards(JwtAuthGuard)
  listBlockedCollectors(@CurrentUser() user: JwtPayload) {
    return this.identityService.listBlockedCollectors(user.sub);
  }

  @Delete("identity/blocks/:collectorId")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  unblockCollector(@CurrentUser() user: JwtPayload, @Param("collectorId") collectorId: string) {
    return this.identityService.unblockCollector(user.sub, collectorId);
  }

  @Post("identity/logout")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  logout(@CurrentUser() user: JwtPayload, @Req() request: FastifyRequest) {
    return this.identityService.logout(user.sub, request.headers.authorization);
  }

  @Delete("identity/me")
  @HttpCode(204)
  @UseGuards(JwtAuthGuard)
  deleteAccount(@CurrentUser() user: JwtPayload) {
    return this.identityService.deleteAccount(user.sub);
  }

  @Post("identity/avatar")
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  uploadAvatar(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.identityService.uploadAvatar(user.sub, body);
  }

  @Get("identity/avatar")
  @UseGuards(JwtAuthGuard)
  async getAvatar(@CurrentUser() user: JwtPayload, @Res() reply: FastifyReply) {
    const bytes = await this.identityService.getAvatarBytes(user.sub);
    reply.header("Content-Type", "image/jpeg");
    reply.header("Cache-Control", "private, max-age=3600");
    return reply.send(Buffer.from(bytes));
  }

  @Get("identity/peers/by-handle/:handle")
  @UseGuards(JwtAuthGuard)
  getPeerProfileByHandle(@CurrentUser() user: JwtPayload, @Param("handle") handle: string) {
    return this.identityService.getPeerProfileByHandle(user.sub, handle);
  }

  @Get("identity/peers/:peerId")
  @UseGuards(JwtAuthGuard)
  getPeerProfile(@CurrentUser() user: JwtPayload, @Param("peerId") peerId: string) {
    return this.identityService.getPeerProfile(user.sub, peerId);
  }

  @Get("identity/peers/:peerId/avatar")
  @UseGuards(JwtAuthGuard)
  async getPeerAvatar(
    @CurrentUser() user: JwtPayload,
    @Param("peerId") peerId: string,
    @Res() reply: FastifyReply,
  ) {
    const bytes = await this.identityService.getPeerAvatarBytes(user.sub, peerId);
    reply.header("Content-Type", "image/jpeg");
    reply.header("Cache-Control", "private, max-age=3600");
    return reply.send(Buffer.from(bytes));
  }
}
