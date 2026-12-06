import "./offline-github.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkMobilePeerStubTypography } from "../check-mobile-peer-stub-typography.mjs";

const profileUiPath = "apps/mobile/src/components/profile-ui.tsx";

test("ListPeerStubRow uses headingSm for initial and handle", () => {
  const source = readFileSync(profileUiPath, "utf8");
  const violations = checkMobilePeerStubTypography({ profileUiSource: source });
  assert.deepEqual(violations, []);
});

test("checkMobilePeerStubTypography fails when handle uses the body Text variant", () => {
  const source = readFileSync(profileUiPath, "utf8");
  const mutated = source.replace(
    /<Text variant="headingSm">\{handle\}<\/Text>/g,
    '<Text variant="body">{handle}</Text>',
  );
  const violations = checkMobilePeerStubTypography({ profileUiSource: mutated });
  assert.ok(
    violations.some((violation) =>
      violation.includes("ListPeerStubRow handle must use the headingSm Text variant"),
    ),
  );
});

test("checkMobilePeerStubTypography fails when initial uses the body Text variant", () => {
  const source = readFileSync(profileUiPath, "utf8");
  const mutated = source.replace(
    /<Text variant="headingSm">\{initial\}<\/Text>/,
    '<Text variant="body">{initial}</Text>',
  );
  const violations = checkMobilePeerStubTypography({ profileUiSource: mutated });
  assert.ok(
    violations.some((violation) =>
      violation.includes("ListPeerStubRow initial badge must use the headingSm Text variant"),
    ),
  );
});
