import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEARCH_COPY } from "@/search/search-copy";

const fieldPath = join(__dirname, "../src/search/search-field.tsx");

function readField() {
  return readFileSync(fieldPath, "utf8");
}

// Vitest has no React Native renderer, so the field's chrome is pinned from its source
// (the pattern of sheet-chrome.test.ts).
describe("Søg field chrome", () => {
  it("renders Back (Tilbage) instead of the search icon while the field is in focus or holds a query", () => {
    const field = readField();

    // The focus state comes from the input's own focus/blur and still reaches the caller's handlers.
    expect(field).toContain("const [focused, setFocused] = useState(false)");
    expect(field).toContain("setFocused(true)");
    expect(field).toContain("setFocused(false)");
    expect(field).toContain("onFocus?.(event)");
    expect(field).toContain("onBlur?.(event)");
    // In focus or holding a query the leading slot is Back with an accessible name; at rest and
    // empty it is the search icon.
    expect(field).toMatch(
      /active \? \(\s*<IconButton\s+testID="search-back"\s+icon="chevron-back"\s+label=\{SEARCH_COPY\.back\}/,
    );
    expect(field).toContain("const active = focused || Boolean(value)");
    expect(field).toContain('<Icon name="search"');
    expect(field.indexOf('testID="search-back"')).toBeLessThan(
      field.indexOf('<Icon name="search"'),
    );
    expect(SEARCH_COPY.back).toBe("Tilbage");
  });

  it("Back blurs the field and clears it", () => {
    const field = readField();

    expect(field).toContain("inputRef.current?.blur()");
    expect(field).toContain("onClear()");
    expect(field).toContain("ref={inputRef}");
  });

  it("keeps clear on the right and the input testID", () => {
    const field = readField();

    expect(SEARCH_COPY.clear).toBe("Ryd søgning");
    // The formatter may break the props over lines.
    expect(field).toMatch(/label=\{SEARCH_COPY\.clear\}\s+onPress=\{onClear\}/);
    expect(field).toContain('testID="search-input"');
    // Clear comes after the input, so it stays on the right.
    expect(field.indexOf("<TextInput")).toBeLessThan(field.indexOf('testID="search-clear"'));
  });
});
