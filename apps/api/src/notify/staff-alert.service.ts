import { type Db, user } from "@kit/db";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { DB } from "../db/db.module.js";
import { composeMail } from "./kinds/registry.js";
import { adminLink } from "./links.js";
import type { MailerAdapter } from "./mailer.adapter.js";
import { MAILER } from "./mailer.token.js";

/**
 * Mails to Staff. Kept apart from NotifyService, which reads moderation for Collector mails, so
 * moderation can call this without a cycle. Never throws: the action that caused the mail stands.
 */
@Injectable()
export class StaffAlertService {
  private readonly logger = new Logger(StaffAlertService.name);

  constructor(
    @Inject(MAILER) private readonly mailer: MailerAdapter,
    @Inject(DB) private readonly db: Db,
  ) {}

  async reportFiled(report: { id: string; reason: string | null; filedAt: Date }): Promise<void> {
    try {
      const staff = await this.db
        .select({ email: user.email })
        .from(user)
        .where(eq(user.role, "admin"));
      const mail = composeMail({
        kind: "report-filed",
        to: "",
        data: {
          reportUrl: adminLink.report(report.id),
          reason: report.reason,
          filedAt: report.filedAt,
        },
      });
      for (const { email } of staff) {
        await this.mailer.send({ ...mail, to: email });
      }
    } catch (error) {
      // Kind and error name only: no address or reason reaches the log.
      const name = error instanceof Error ? error.name : "unknown error";
      this.logger.warn(`Mail of kind report-filed was not delivered (${name}).`);
    }
  }
}
