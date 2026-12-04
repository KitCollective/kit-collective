import { describe, expect, it } from "vitest";
import { seasonColumns } from "@/collection/side-page-style";

describe("seasonColumns", () => {
  it("lays the seasons three a row at normal text", () => {
    expect(seasonColumns(1)).toBe(3);
  });

  it("goes to one column with large text, so no word breaks inside a tile", () => {
    expect(seasonColumns(3.5)).toBe(1);
  });
});
