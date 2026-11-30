import assert from "node:assert/strict";
import test from "node:test";
import { CATALOG_MARK_ENTITY_TYPES, catalogMarkVisibility } from "../dist/index.js";

test("a new club, national team or league mark is visible to Collectors, honours stay admin-only", () => {
  assert.deepEqual(
    Object.fromEntries(
      CATALOG_MARK_ENTITY_TYPES.map((type) => [type, catalogMarkVisibility(type)]),
    ),
    { club: "public", league: "public", honour: "admin_only", national_team: "public" },
  );
});
