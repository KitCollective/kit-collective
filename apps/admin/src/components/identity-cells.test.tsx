// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PersonCell } from "./IdentityCells.js";

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("The person cell (ticket 46)", () => {
  it("falls back to the monogram when the Collector has no handle yet", async () => {
    await act(async () =>
      root.render(<PersonCell handle="" email="bo@example.com" staff={false} monogram="BO" />),
    );
    expect(host.querySelector(".avatar-initials")?.textContent).toBe("BO");
  });
});
