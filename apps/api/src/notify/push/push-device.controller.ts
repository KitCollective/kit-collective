import { pushDeviceRegisterSchema, pushDeviceUnregisterSchema } from "@kit/api-contract";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  HttpCode,
  Put,
  UseGuards,
} from "@nestjs/common";
import { CurrentUser } from "../../identity/current-user.decorator.js";
import type { JwtPayload } from "../../identity/identity.service.js";
import { JwtAuthGuard } from "../../identity/jwt-auth.guard.js";
import { PushService } from "./push.service.js";

@Controller("notify/push-devices")
@UseGuards(JwtAuthGuard)
export class PushDeviceController {
  constructor(private readonly pushService: PushService) {}

  @Put()
  @HttpCode(204)
  async register(@CurrentUser() user: JwtPayload, @Body() body: unknown): Promise<void> {
    const parsed = pushDeviceRegisterSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("Invalid push device");
    }
    await this.pushService.register(user.sub, parsed.data);
  }

  @Delete()
  @HttpCode(204)
  async unregister(@CurrentUser() user: JwtPayload, @Body() body: unknown): Promise<void> {
    const parsed = pushDeviceUnregisterSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException("Invalid push device");
    }
    await this.pushService.unregister(user.sub, parsed.data.token);
  }
}
