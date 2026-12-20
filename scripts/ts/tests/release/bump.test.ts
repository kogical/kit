import { describe, expect, test } from "bun:test";
import {
  computeDistTag,
  computeNextVersion,
  isValidSemver,
} from "../../src/release/bump.ts";

describe("release bump helpers", () => {
  test("computes patch, minor, major, and explicit semver targets", () => {
    expect(computeNextVersion("0.1.1", "patch")).toBe("0.1.2");
    expect(computeNextVersion("0.1.1", "minor")).toBe("0.2.0");
    expect(computeNextVersion("0.1.1", "major")).toBe("1.0.0");
    expect(computeNextVersion("0.1.1", "v0.2.0-beta.1")).toBe("0.2.0-beta.1");
    expect(() => computeNextVersion("0.1.1", "banana")).toThrow();
    expect(isValidSemver("0.2.0-rc.1")).toBe(true);
    expect(isValidSemver("01.0.0")).toBe(false);
  });

  test("maps prerelease tags to npm dist-tags matching publish.yml", () => {
    expect(computeDistTag("1.0.0")).toBe("latest");
    expect(computeDistTag("1.0.0-beta.1")).toBe("beta");
    expect(computeDistTag("1.0.0-0.1")).toBe("next");
  });
});
