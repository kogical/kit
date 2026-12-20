import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkDocs } from "./check.ts";

const tempDirs: string[] = [];

function makeRepo(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "kogical-docs-check-"));
  tempDirs.push(dir);
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("checkDocs", () => {
  test("passes for a valid docs tree", () => {
    const root = makeRepo({
      "src/index.ts": "export {};\n",
      "docs/README.md":
        "# Docs\n\nVerified: 2026-12-20\n\n- [topic.md](topic.md)\n",
      "docs/topic.md":
        "# Topic\n\nVerified: 2026-12-20 · Covers: `src/index.ts`\n\nSummary.\n",
    });

    const result = checkDocs(root);
    expect(result.errors).toEqual([]);
    expect(result.fileCount).toBe(2);
  });

  test("reports missing header, broken link, missing index entry, and non-markdown files", () => {
    const root = makeRepo({
      "docs/README.md": "# Docs\n\nVerified: 2026-12-20\n",
      "docs/bad.md": "# Bad\nNo blank line\nSee [missing](missing.md).\n",
      "docs/image.png": "binary",
    });

    const result = checkDocs(root);
    expect(result.errors.some((e) => e.includes("only Markdown"))).toBe(true);
    expect(
      result.errors.some((e) => e.includes('must start with "# Title"')),
    ).toBe(true);
    expect(
      result.errors.some((e) => e.includes("broken link missing.md")),
    ).toBe(true);
    expect(
      result.errors.some((e) => e.includes("not linked from docs/README.md")),
    ).toBe(true);
  });

  test("reports missing covered paths and line limits", () => {
    const root = makeRepo({
      "docs/README.md":
        "# Docs\n\nVerified: 2026-12-20\n\n- [big.md](big.md)\n",
      "docs/big.md":
        "# Big\n\nVerified: 2026-12-20 · Covers: `nope.ts`\n\n" +
        "line\n".repeat(10),
    });

    const result = checkDocs(root, { maxFileLines: 8, maxTotalLines: 10 });
    expect(
      result.errors.some((e) => e.includes("covered path `nope.ts`")),
    ).toBe(true);
    expect(result.errors.some((e) => e.includes("(max 8)"))).toBe(true);
    expect(result.errors.some((e) => e.includes("(max 10)"))).toBe(true);
  });
});
