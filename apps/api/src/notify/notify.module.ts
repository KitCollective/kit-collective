import { Global, Module } from "@nestjs/common";
import { ModerationModule } from "../moderation/moderation.module.js";
import { createMailerAdapter } from "./create-mailer.adapter.js";
import { EmailAssetsController } from "./email-assets.controller.js";
import { MAILER } from "./mailer.token.js";
import { NotifyService } from "./notify.service.js";
import { createPushSender } from "./push/create-push-sender.js";
import { PushService } from "./push/push.service.js";
import { PushDeviceController } from "./push/push-device.controller.js";
import { PUSH_SENDER } from "./push/push-sender.adapter.js";
import { SortingNoticeService } from "./push/sorting-notice.service.js";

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
    {
      provide: PUSH_SENDER,
      useFactory: () => createPushSender(),
    },
    PushService,
    SortingNoticeService,
  ],
  exports: [MAILER, NotifyService, SortingNoticeService],
})
export class NotifyModule {}
