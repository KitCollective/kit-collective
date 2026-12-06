// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CountryName, Flag, flagUrl } from "./Flag.js";

let host: HTMLElement;
let root: Root;

async function render(node: ReactNode) {
  await act(async () => {
    root.render(node);
  });
}

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("flagUrl", () => {
  it("finds the bundled 4:3 flag by the country's iso3166 in any case", () => {
    expect(flagUrl("DK")).toMatch(/4x3\/dk\.svg/);
    expect(flagUrl("gb-sct")).toMatch(/4x3\/gb-sct\.svg/);
    expect(flagUrl("XK")).toMatch(/4x3\/xk\.svg/);
  });

  it("has no flag for no country or a code with no flag", () => {
    expect(flagUrl(null)).toBeNull();
    expect(flagUrl(undefined)).toBeNull();
    expect(flagUrl("")).toBeNull();
    expect(flagUrl("zz")).toBeNull();
    expect(flagUrl("../dk")).toBeNull();
  });
});

describe("Flag", () => {
  it("is a decorative 4:3 image, 16 by 12 beside text", async () => {
    await render(<Flag code="DK" />);
    const image = host.querySelector("img");
    expect(image?.getAttribute("src")).toMatch(/dk\.svg/);
    expect(image?.getAttribute("alt")).toBe("");
    expect(image?.getAttribute("aria-hidden")).toBe("true");
    expect(image?.getAttribute("width")).toBe("16");
    expect(image?.getAttribute("height")).toBe("12");
    expect(image?.className).toBe("flag");
    expect(image?.getAttribute("loading")).toBe("lazy");
  });

  it("is 32 by 24 as a mark", async () => {
    await render(<Flag code="dk" size="mark" />);
    const image = host.querySelector("img");
    expect(image?.getAttribute("width")).toBe("32");
    expect(image?.getAttribute("height")).toBe("24");
    expect(image?.className).toBe("flag flag--mark");
  });

  it("shows nothing, not a placeholder, when the country has no flag", async () => {
    await render(<Flag code="zz" />);
    expect(host.innerHTML).toBe("");
    await render(<Flag code={null} />);
    expect(host.innerHTML).toBe("");
  });
});

describe("CountryName", () => {
  it("puts the flag before the name, and the name is what is read", async () => {
    await render(<CountryName code="DK" name="Denmark" />);
    const wrap = host.querySelector(".country-name");
    expect(wrap?.textContent).toBe("Denmark");
    expect(wrap?.firstElementChild?.tagName).toBe("IMG");
    expect(wrap?.lastElementChild?.textContent).toBe("Denmark");
  });

  it("is the name alone when the country has no flag", async () => {
    await render(<CountryName code={null} name="No country" />);
    expect(host.querySelector("img")).toBeNull();
    expect(host.textContent).toBe("No country");
  });
});
