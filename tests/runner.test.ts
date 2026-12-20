import { describe, expect, test } from "bun:test";
import {
  appendLogChunk,
  formatLogViewport,
  truncateLine,
} from "../src/runner.ts";

describe("log viewport runner helpers", () => {
  test("strips ANSI escapes and honors carriage-return overwrites", () => {
    let buf = appendLogChunk([], "\x1b[32m[1/3]\x1b[0m build");
    buf = appendLogChunk(buf, "\r[2/3] link\n[3/3] done\n");
    expect(buf).toEqual(["[2/3] link", "[3/3] done", ""]);
  });

  test("truncates long and wide lines cleanly and caps viewport height while running", () => {
    expect(truncateLine("abcdefghij", 6)).toBe("abcde…");
    expect(truncateLine("中文テストabc", 6)).toBe("中文…");
    expect(
      Bun.stringWidth(truncateLine("中文テストabc", 6)),
    ).toBeLessThanOrEqual(6);
    const running = formatLogViewport({
      label: "just dock update",
      lines: ["l1", "l2", "l3", "l4", "l5"],
      maxLines: 3,
      maxCols: 40,
      elapsedMs: 1200,
      status: "running",
      spinnerIndex: 0,
      indent: "  ",
      color: "none",
    });
    expect(running).toHaveLength(5);
    expect(running.join("\n")).toContain("l3");
    expect(running.join("\n")).toContain("l5");
    expect(running.join("\n")).not.toContain("l1");

    const ok = formatLogViewport({
      label: "just dock update",
      lines: ["l1", "Installed dock."],
      maxLines: 3,
      maxCols: 40,
      elapsedMs: 2400,
      status: "ok",
      indent: "  ",
      color: "none",
    });
    expect(ok).toHaveLength(2);
    expect(ok[1]).toContain("Installed dock.");
  });
});
