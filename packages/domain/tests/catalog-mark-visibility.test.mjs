import assert from "node:assert/strict";
import test from "node:test";
import { CATALOG_MARK_ENTITY_TYPES, catalogMarkVisibility } from "../dist/index.js";

test("a new club or national team mark is visible to Collectors, the rest stay admin-only", () => {
  assert.deepEqual(
    Object.fromEntries(
      CATALOG_MARK_ENTITY_TYPES.map((type) => [type, catalogMarkVisibility(type)]),
    ),
    { club: "public", league: "admin_only", honour: "admin_only", national_team: "public" },
  );
});
