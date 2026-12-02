import { type AdminReportDrill, adminReportDrillSchema } from "@kit/api-contract";
import { Injectable, NotFoundException } from "@nestjs/common";
import { IdentityService } from "../identity/identity.service.js";
import { ModerationService } from "../moderation/moderation.service.js";
import { AdminCollectionService } from "./admin-collection.service.js";

const FIRST_PAGE = { limit: 50, offset: 0 };

/**
 * Reads one report with what Staff needs to decide it. Only reads: each part comes from the
 * module that owns it.
 */
@Injectable()
export class AdminReportDrillService {
  constructor(
    private readonly moderation: ModerationService,
    private readonly identity: IdentityService,
    private readonly collection: AdminCollectionService,
  ) {}

  async read(id: string): Promise<AdminReportDrill> {
    const [report] = await this.collection.nameReportJerseys([await this.moderation.getReport(id)]);
    if (!report) {
      throw new NotFoundException("Report not found");
    }
    const peerId = report.reported.id;
    // The reported Collector deleted their account: the report and earlier ones stay, nothing else.
    if (report.reported.handle === null) {
      return adminReportDrillSchema.parse({
        report,
        reported: null,
        jerseys: { total: 0, rows: [] },
        earlierReports: await this.moderation.listReportsAbout(peerId, id, FIRST_PAGE),
      });
    }
    // Read as the Collector reads their own peer view, so a block between Staff and them does
    // not hide the profile, and the facts are the ones other Collectors see.
    const [profile, jerseys, earlierReports, suspended] = await Promise.all([
      this.identity.getPeerProfile(peerId, peerId),
      this.collection.listCollectorJerseys(peerId, FIRST_PAGE, { visibleToOthers: true }),
      this.moderation.listReportsAbout(peerId, id, FIRST_PAGE),
      this.collection.getSuspension(peerId),
    ]);

    return adminReportDrillSchema.parse({
      report,
      reported: {
        id: profile.id,
        handle: profile.handle,
        aboutMe: profile.aboutMe,
        countryLabel: profile.countryLabel,
        city: profile.showCity ? profile.city : null,
        avatarPath: profile.avatarUrl ? profile.avatarUrl.replace(/^\/v1/, "") : null,
        suspended,
      },
      jerseys,
      earlierReports,
    });
  }
}
