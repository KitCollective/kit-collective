import { Global, Module } from "@nestjs/common";
import { ModerationModule } from "../moderation/moderation.module.js";
import { createMailerAdapter } from "./create-mailer.adapter.js";
import { EmailAssetsController } from "./email-assets.controller.js";
import { MAILER } from "./mailer.token.js";
import { MessageMailService } from "./message-mail.service.js";
import { NotifyService } from "./notify.service.js";
import { createPushSender } from "./push/create-push-sender.js";
import { PushService } from "./push/push.service.js";
import { PushDeviceController } from "./push/push-device.controller.js";
import { PushGate } from "./push/push-gate.service.js";
import { PUSH_SENDER } from "./push/push-sender.adapter.js";
import { SortingNoticeService } from "./push/sorting-notice.service.js";
import { StaffAlertService } from "./staff-alert.service.js";

@Global()
@Module({
  imports: [ModerationModule],
  controllers: [EmailAssetsController, PushDeviceController],
  providers: [
    {
      provide: MAILER,
      useFactory: () => createMailerAdapter(),
    },
    NotifyService,
    MessageMailService,
    {
      provide: PUSH_SENDER,
      useFactory: () => createPushSender(),
    },
    PushService,
    PushGate,
    SortingNoticeService,
    StaffAlertService,
  ],
  exports: [
    MAILER,
    NotifyService,
    MessageMailService,
    PushGate,
    SortingNoticeService,
    StaffAlertService,
  ],
})
export class NotifyModule {}
