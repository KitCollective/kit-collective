// The approver app's record of Nicklas's Slack button press (never his own words, never an agent's).
import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { isApprovalRecord } from "../lib/review-risk.mjs";

const HEAD = "a".repeat(40);
const APP = 4242;
const T = "2026-12-12T10:00:00Z";
const record = (o = {}) => ({
  body: `<!-- kc-approval pr=7 head=${HEAD} source=slack -->\nRecorded for the product owner.`,
  user: { type: "Bot" },
  performed_via_github_app: { id: APP },
  created_at: T,
  updated_at: T,
  ...o,
});

test("a record from the approver app for this pull request and head counts", () => {
  assert.equal(isApprovalRecord(record(), 7, HEAD, APP), true);
});

for (const [name, comment, number, head, app] of [
  ["no app configured (fail closed)", record(), 7, HEAD, null],
  ["another pull request", record(), 8, HEAD, APP],
  ["a head that moved", record(), 7, "b".repeat(40), APP],
  ["another app", record({ performed_via_github_app: { id: 1 } }), 7, HEAD, APP],
  [
    "a person typing the marker",
    record({ performed_via_github_app: null, user: { type: "User" } }),
    7,
    HEAD,
    APP,
  ],
  ["an edited comment", record({ updated_at: "2026-12-12T10:05:00Z" }), 7, HEAD, APP],
  [
    "a marker that is not first",
    record({ body: `x\n<!-- kc-approval pr=7 head=${HEAD} source=slack -->` }),
    7,
    HEAD,
    APP,
  ],
  [
    "a short head",
    record({ body: "<!-- kc-approval pr=7 head=abc source=slack -->" }),
    7,
    "abc",
    APP,
  ],
]) {
  test(`${name} does not count`, () => {
    assert.equal(isApprovalRecord(comment, number, head, app), false);
  });
}
