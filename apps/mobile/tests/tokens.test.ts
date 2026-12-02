import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { tabBarContentInset } from "../src/components/tab-bar-metrics";

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      sourceFiles(path, found);
    } else if (/\.(ts|tsx)$/.test(name)) {
      found.push(path);
    }
  }
  return found;
}

describe("one theme", () => {
  const root = join(__dirname, "..");
  const files = [...sourceFiles(join(root, "src")), ...sourceFiles(join(root, "app"))];

  it("has no module that reads the retired theme", () => {
    const offenders = files.filter((file) => {
      if (/\.test\.tsx?$/.test(file)) return false;
      const source = readFileSync(file, "utf8");
      return /(?:theme\/|\.\/|\.\.\/)(?:tokens|use-theme|brand-fonts-resolve)["']|\buseTheme\(|\buseTypography\(/.test(
        source,
      );
    });
    expect(offenders).toEqual([]);
  });

  it("keeps the theme folder free of the old token files", () => {
    const names = readdirSync(join(root, "src/theme"));
    expect(names).not.toContain("tokens.ts");
    expect(names).not.toContain("use-theme.ts");
  });
});

describe("tab bar content padding", () => {
  it("composes the reserve from the spacing scale", () => {
    expect(tabBarContentInset(34)).toBe(91);
  });
});
