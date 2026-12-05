import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Milestone 9 deletes the old shell (ticket 53; docs/design-system.md, Revision 2026-12-04). What
 * it left must not come back: its components, its class names, zebra rows and native selects.
 * Everything Vite builds Admin from is read: the source (tests aside), its CSS and index.html.
 */
const here = dirname(fileURLToPath(import.meta.url));

function files(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) {
      return files(path);
    }
    return /\.(tsx?|css)$/.test(name) && !name.includes(".test.") ? [path] : [];
  });
}

const BUILT = [...files(here), join(here, "../index.html")].map((path) => ({
  path: relative(join(here, ".."), path),
  source: readFileSync(path, "utf8"),
}));

/** The old shell's components and the files they lived in. */
const OLD_COMPONENTS = [
  "FiltersSheet",
  "HeaderSearch",
  "ConfirmSheet",
  "CollectorsPage",
  "UserDataTable",
];

/** Class names of the old shell, whatever a page or the CSS calls them. */
const OLD_CLASSES = [
  // The waffle place switcher and the wordmark header (ticket 41).
  "app-header",
  "app-wordmark",
  "header-actions",
  "header-icon-btn",
  "header-menu",
  "header-menu-list--places",
  "place-tile",
  "place-tile-icon",
  "place-tile-label",
  "place-tile-count",
  // The header's search, before the data table carried its own.
  "header-search",
  "header-search-icon",
  "topbar-search",
  // The Filters sheet.
  "filter-facet",
  "filter-combobox-trigger",
  "filter-combobox-menu",
  "filter-option",
  "filter-option-list",
  "filter-search",
  "sheet-layer--end",
  "sheet-panel--end",
  "sheet-panel-header",
  "sheet-panel-body",
  "sheet-panel-footer",
  // The old top tabs and the User Data chips.
  "top-tab",
  "top-tabs",
  "toolbar-tabs",
  "chip-group-legend",
  "count-badge--inline",
  // Chip groups as a view switch: the club page's Players, Jerseys and Honours are Segmented.
  "chip-group",
  "toolbar-chips",
  "drill-tabs",
  // The old data table: its second style beside the shared one, and the audit's own rows.
  "data-table--v2",
  "audit-filters",
  "audit-row",
  "audit-actor",
  "audit-details",
  "audit-details-row",
  // The identity strip and stats rows the record page replaced.
  "summary-panel",
  "identity-strip",
  "stats-row",
  // The wrapper of a native select.
  "season-field",
];

const classPattern = (name: string) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`);

function found(pattern: RegExp, only: (path: string) => boolean = () => true): string[] {
  return BUILT.filter(({ path, source }) => only(path) && pattern.test(source)).map(
    ({ path }) => path,
  );
}

const css = (path: string) => path.endsWith(".css");

describe("The old shell is gone (ticket 53)", () => {
  it("reads the whole Admin build: its source, its CSS and index.html", () => {
    const paths = BUILT.map(({ path }) => path);
    expect(paths).toContain("src/AdminRoutes.tsx");
    expect(paths).toContain("src/styles/admin.css");
    expect(paths).toContain("index.html");
    expect(paths.some((path) => path.includes(".test."))).toBe(false);
  });

  it.each(OLD_COMPONENTS)("has no %s", (name) => {
    expect(found(classPattern(name))).toEqual([]);
  });

  it.each(OLD_CLASSES)("has no class %s", (name) => {
    expect(found(classPattern(name))).toEqual([]);
  });

  it("has no zebra rows", () => {
    expect(found(/nth-child\((odd|even|2n)\)/)).toEqual([]);
  });

  it("has no native select: the shared Select replaces every one", () => {
    expect(found(/<select[\s>]/)).toEqual([]);
    expect(found(/HTMLSelectElement/)).toEqual([]);
    // Nor a CSS rule for one.
    expect(found(/(^|[\s,}])select(\s*[,{:[]|\s+[.#\w])/m, css)).toEqual([]);
  });

  it("finds an old name when one comes back", () => {
    // The check itself: it would catch the old pieces in the shapes they had.
    expect(classPattern("header-search").test('<div className="header-search">')).toBe(true);
    expect(classPattern("header-search").test('<div className="header-search-field">')).toBe(false);
    expect(classPattern("season-field").test("season-field-row")).toBe(false);
    expect(/nth-child\((odd|even|2n)\)/.test("tr:nth-child(odd) {")).toBe(true);
    expect(/<select[\s>]/.test('<select id="x">')).toBe(true);
    expect(/(^|[\s,}])select(\s*[,{:[]|\s+[.#\w])/m.test("button,\ninput,\nselect {")).toBe(true);
    expect(/(^|[\s,}])select(\s*[,{:[]|\s+[.#\w])/m.test(".select-trigger {")).toBe(false);
  });
});
