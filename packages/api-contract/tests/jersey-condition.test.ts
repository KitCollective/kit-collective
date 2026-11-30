import { describe, expect, it } from "vitest";
import {
  adminCollectorJerseyDrillSchema,
  collectionJerseySchema,
  collectionJerseyUpdateSchema,
  collectionPeerJerseySchema,
  collectionSaveRequestSchema,
} from "../src/index.js";

const contracts = {
  save: collectionSaveRequestSchema,
  update: collectionJerseyUpdateSchema,
  jersey: collectionJerseySchema,
  peer: collectionPeerJerseySchema,
  adminDrill: adminCollectorJerseyDrillSchema,
};

/** Only the issues on `condition`: the rest of each body is left out on purpose. */
function conditionIssues(schema: (typeof contracts)[keyof typeof contracts], condition: unknown) {
  const result = schema.safeParse({ condition });
  if (result.success) {
    return [];
  }
  return result.error.issues.filter((issue) => issue.path[0] === "condition");
}

describe("jersey condition in the contract", () => {
  for (const [name, schema] of Object.entries(contracts)) {
    it(`${name} accepts every whole number from 1 to 10`, () => {
      for (const condition of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
        expect(conditionIssues(schema, condition), String(condition)).toEqual([]);
      }
    });

    it(`${name} rejects anything outside 1 to 10`, () => {
      for (const condition of [0, 11, -1, 7.5, "7", "used", "new", "worn", null, undefined]) {
        expect(conditionIssues(schema, condition), String(condition)).not.toEqual([]);
      }
    });
  }
});
