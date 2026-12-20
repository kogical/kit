import { describe, expect, test } from "bun:test";
import { PACKAGE_NAME } from "./index.ts";

describe("@kogical/kit", () => {
  test("exports the package name", () => {
    expect(PACKAGE_NAME).toBe("@kogical/kit");
  });
});
