import { describe, expect, it } from "vitest";
import {
  FOREIGN_JERSEY_ROUTE,
  routeIndexIn,
  sitsAboveForeignJersey,
  sitsDirectlyAboveForeignJerseyOf,
} from "@/search/foreign-jersey-route";

describe("routes above the foreign jersey detail (KIT-290)", () => {
  it("is false for the Søg index and the detail itself", () => {
    const names = ["index", FOREIGN_JERSEY_ROUTE];

    expect(sitsAboveForeignJersey(names, 0)).toBe(false);
    expect(sitsAboveForeignJersey(names, 1)).toBe(false);
  });

  it("is true for Send bud and Peer Profil pushed from the detail", () => {
    const names = ["index", FOREIGN_JERSEY_ROUTE, "send-bid/[jerseyId]", "peer/[handle]"];

    expect(sitsAboveForeignJersey(names, 2)).toBe(true);
    expect(sitsAboveForeignJersey(names, 3)).toBe(true);
  });

  it("is false for routes pushed from the Søg index, which keep the Tab bar", () => {
    const names = ["index", "club/[clubId]", "peer/[handle]"];

    expect(sitsAboveForeignJersey(names, 1)).toBe(false);
    expect(sitsAboveForeignJersey(names, 2)).toBe(false);
  });
});

describe("Send bud directly above the detail of its own jersey (KIT-291)", () => {
  const detail = (jerseyId: string) => ({ name: FOREIGN_JERSEY_ROUTE, params: { jerseyId } });
  const sendBid = { name: "send-bid/[jerseyId]" };

  it("is true when the detail of the same jersey is the route below", () => {
    expect(
      sitsDirectlyAboveForeignJerseyOf([{ name: "index" }, detail("j1"), sendBid], 2, "j1"),
    ).toBe(true);
  });

  it("is false from an Indbakke thread, where Send bud has no detail below", () => {
    expect(sitsDirectlyAboveForeignJerseyOf([{ name: "index" }, sendBid], 1, "j1")).toBe(false);
    expect(sitsDirectlyAboveForeignJerseyOf([sendBid], 0, "j1")).toBe(false);
  });

  it("is false when a leftover detail of another jersey sits below", () => {
    expect(
      sitsDirectlyAboveForeignJerseyOf([{ name: "index" }, detail("j2"), sendBid], 2, "j1"),
    ).toBe(false);
  });
});

// expo-router 58: during render, navigation.getState() is the state committed before the push.
describe("a route that the state read during render does not list yet", () => {
  const stale = [
    { key: "index-1", name: "index" },
    { key: "detail-1", name: FOREIGN_JERSEY_ROUTE, params: { jerseyId: "j1" } },
  ];

  it("is the one being pushed, on top", () => {
    expect(routeIndexIn(stale, "send-bid-1")).toBe(2);
    expect(routeIndexIn(stale, "detail-1")).toBe(1);
  });

  it("still names Send bud as above the detail, so it is presented full screen", () => {
    const names = stale.map((route) => route.name);

    expect(sitsAboveForeignJersey(names, routeIndexIn(stale, "send-bid-1"))).toBe(true);
  });

  it("still finds the detail of its jersey below Send bud, so the sent-bid Toast is remembered", () => {
    expect(sitsDirectlyAboveForeignJerseyOf(stale, routeIndexIn(stale, "send-bid-1"), "j1")).toBe(
      true,
    );
    expect(sitsDirectlyAboveForeignJerseyOf(stale, routeIndexIn(stale, "send-bid-1"), "j2")).toBe(
      false,
    );
  });
});
