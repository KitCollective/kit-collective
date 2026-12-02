import { collectionReportPeerRequestSchema } from "@kit/api-contract";
import { describe, expect, it } from "vitest";
import { reportPeerBody } from "../src/search/browse-view-model";

const JERSEY = "00000000-0000-4000-9000-0000000000e1";

describe("What Rapportér sends", () => {
  it("names the jersey when the Sheet was opened from it", () => {
    const body = reportPeerBody(JERSEY);

    expect(body).toEqual({ userJerseyId: JERSEY });
    expect(collectionReportPeerRequestSchema.parse(body)).toEqual({ userJerseyId: JERSEY });
  });

  it("names no jersey when the Sheet was opened from a profile", () => {
    const body = reportPeerBody(null);

    expect(body).toEqual({});
    expect(collectionReportPeerRequestSchema.parse(body)).toEqual({});
  });
});
