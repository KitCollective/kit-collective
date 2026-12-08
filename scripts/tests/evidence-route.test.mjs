import "./offline-github.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { routeEvidence } from "../lib/evidence-route.mjs";

const PUBLIC = "public-pr";
const PRIVATE = "private-issue";

test("the website surface with no real people's data is the only public route", () => {
  assert.equal(routeEvidence({ surface: "web", holdsRealPeopleData: false }), PUBLIC);
});

test("app and admin evidence goes to the private issue", () => {
  for (const surface of ["app", "admin"]) {
    assert.equal(routeEvidence({ surface, holdsRealPeopleData: false }), PRIVATE, surface);
  }
});

test("evidence holding real people's data never goes public, on any surface", () => {
  for (const surface of ["web", "app", "admin", "unknown", "", undefined]) {
    assert.equal(routeEvidence({ surface, holdsRealPeopleData: true }), PRIVATE, String(surface));
  }
});

test("real-data is a declaration: anything but an explicit false is treated as real data", () => {
  for (const flag of [undefined, null, "false", 0, "", "no", "true", 1, {}, []]) {
    assert.equal(
      routeEvidence({ surface: "web", holdsRealPeopleData: flag }),
      PRIVATE,
      String(flag),
    );
  }
  assert.equal(routeEvidence({ surface: "web" }), PRIVATE);
});

test("an unknown, empty or case-variant surface fails closed to private", () => {
  const unknown = [
    "mobile",
    "website",
    "api",
    "unknown",
    "",
    " ",
    "Web",
    "WEB",
    "wEb",
    " web",
    "web ",
    "web\n",
    "w e b",
    "web/admin",
    "web,app",
    "App",
    "ADMIN",
    "undefined",
    "null",
    "__proto__",
    "constructor",
    "toString",
    "hasOwnProperty",
  ];
  for (const surface of unknown) {
    assert.equal(
      routeEvidence({ surface, holdsRealPeopleData: false }),
      PRIVATE,
      JSON.stringify(surface),
    );
  }
});

test("a surface that is not a string fails closed to private", () => {
  for (const surface of [
    undefined,
    null,
    0,
    1,
    true,
    false,
    {},
    ["web"],
    { toString: () => "web" },
  ]) {
    assert.equal(routeEvidence({ surface, holdsRealPeopleData: false }), PRIVATE, String(surface));
  }
});

test("a missing or malformed input fails closed to private", () => {
  for (const input of [undefined, null, {}, "web", 5, []]) {
    assert.equal(routeEvidence(input), PRIVATE, JSON.stringify(input));
  }
});

test("only the exact input {surface: 'web', holdsRealPeopleData: false} reaches the public route", () => {
  const surfaces = [
    "web",
    "app",
    "admin",
    "Web",
    "",
    "x",
    undefined,
    null,
    7,
    " web",
    "web ",
    "WEB",
  ];
  const flags = [false, true, undefined, null, 0, 1, "false", ""];
  const reachedPublic = [];
  for (const surface of surfaces) {
    for (const holdsRealPeopleData of flags) {
      if (routeEvidence({ surface, holdsRealPeopleData }) === PUBLIC) {
        reachedPublic.push([surface, holdsRealPeopleData]);
      }
    }
  }
  assert.deepEqual(reachedPublic, [["web", false]]);
});

test("the answer is always one of the two routes", () => {
  for (const surface of ["web", "app", "admin", "zzz", undefined]) {
    for (const holdsRealPeopleData of [true, false, undefined]) {
      assert.ok([PUBLIC, PRIVATE].includes(routeEvidence({ surface, holdsRealPeopleData })));
    }
  }
});
