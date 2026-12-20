import { describe, expect, test } from "bun:test";
import { renderMultiSelectFrame, renderSelectFrame } from "../src/prompts.ts";

describe("prompt renderers", () => {
  test("shows hints only on active row and formats disabled/error states", () => {
    const sel = renderSelectFrame({
      state: "active",
      cursor: 0,
      value: "install",
      message: "Action",
      indent: "  ",
      color: "none",
      options: [
        { value: "install", label: "Install", hint: "first hint" },
        {
          value: "uninstall",
          label: "Uninstall",
          hint: "second hint",
          disabled: true,
        },
      ],
    });
    expect(sel).toContain("› Install  first hint");
    expect(sel).toContain("· Uninstall");
    expect(sel).not.toContain("second hint");

    const multi = renderMultiSelectFrame({
      state: "error",
      cursor: 1,
      values: ["dock"],
      message: "Extensions",
      error: "Select at least one",
      indent: "  ",
      color: "none",
      options: [
        { value: "dock", label: "dock", hint: "hidden hint" },
        { value: "glass", label: "glass", hint: "active hint" },
      ],
    });
    expect(multi).toContain("[x] dock");
    expect(multi).not.toContain("hidden hint");
    expect(multi).toContain("› [ ] glass  active hint");
    expect(multi).toContain("Select at least one");
  });
});
