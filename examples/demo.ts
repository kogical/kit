#!/usr/bin/env bun
// Preview the KOGICAL inline hero animation (and optional wizard prompts).
//
//   bun run examples/demo.ts [--static] [--plain] [--boring] [--breathe] [--wizard] [--json]
//                            [--mode install|uninstall] [--components a,b] [--yes]
//                            [--subtitle "text"] [--duration 1500]
import { parseArgs } from "node:util";
import type { ColorMode } from "../src/brand.ts";
import { getHeroFrameLines, HERO_DEFAULTS, HERO_HEIGHT } from "../src/hero.ts";
import { confirm, isCancel, multiselect, select } from "../src/prompts.ts";
import { createHero, type HeroBreathHandle } from "../src/terminal.ts";

export const DEMO_COMPONENTS = ["dock", "battery", "glass", "updater"] as const;

export type DemoMode = "install" | "uninstall";
export type DemoComponent = (typeof DEMO_COMPONENTS)[number];

export interface WizardJsonResult {
  mode: DemoMode;
  components: DemoComponent[];
  confirmed: boolean;
}

export interface HeroJsonResult {
  name: "kogical";
  height: number;
  width: number;
  lines: readonly string[];
  subtitle?: string;
}

export interface ResolvedWizardFlags {
  mode?: DemoMode;
  components?: DemoComponent[];
  confirmed?: boolean;
}

const VALID_MODES = new Set<string>(["install", "uninstall"]);
const VALID_COMPONENTS = new Set<string>(DEMO_COMPONENTS);

function isDemoMode(value: string): value is DemoMode {
  return VALID_MODES.has(value);
}

function isDemoComponent(value: string): value is DemoComponent {
  return VALID_COMPONENTS.has(value);
}

export function resolveWizardFlags(input: {
  mode?: string | undefined;
  components?: string | undefined;
  yes: boolean;
  json: boolean;
}): { ok: true; value: ResolvedWizardFlags } | { ok: false; error: string } {
  const value: ResolvedWizardFlags = {};

  if (input.mode !== undefined) {
    if (!isDemoMode(input.mode)) {
      return {
        ok: false,
        error: `invalid --mode "${input.mode}" (expected install or uninstall)`,
      };
    }
    value.mode = input.mode;
  } else if (input.json) {
    return {
      ok: false,
      error: "missing required flag --mode (install|uninstall) in --json mode",
    };
  }

  if (input.components !== undefined) {
    const raw = input.components
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
    if (raw.length === 0) {
      return { ok: false, error: "--components must name at least one item" };
    }
    const parsed: DemoComponent[] = [];
    for (const item of raw) {
      if (!isDemoComponent(item)) {
        return {
          ok: false,
          error: `unknown component "${item}" (expected one of: ${DEMO_COMPONENTS.join(", ")})`,
        };
      }
      if (!parsed.includes(item)) parsed.push(item);
    }
    value.components = parsed;
  } else if (input.json) {
    return {
      ok: false,
      error: `missing required flag --components (${DEMO_COMPONENTS.join(",")}) in --json mode`,
    };
  }

  if (input.yes) {
    value.confirmed = true;
  } else if (input.json) {
    return {
      ok: false,
      error:
        "missing required flag --yes in --json mode (will not prompt stdin)",
    };
  }

  return { ok: true, value };
}

export function buildHeroJson(subtitle?: string): HeroJsonResult {
  const lines = getHeroFrameLines({
    progress: 1,
    color: "none",
    ...(subtitle !== undefined ? { subtitle } : {}),
  });
  const width = Math.max(0, ...lines.map((line) => line.length));
  return {
    name: "kogical",
    height: HERO_HEIGHT,
    width,
    lines,
    ...(subtitle !== undefined ? { subtitle } : {}),
  };
}

function writeJson(payload: unknown): void {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

async function main(): Promise<number> {
  const rawArgs = Bun.argv.slice(2);
  let values: {
    static: boolean;
    plain: boolean;
    boring: boolean;
    breathe: boolean;
    wizard: boolean;
    json: boolean;
    yes: boolean;
    mode?: string | undefined;
    components?: string | undefined;
    subtitle?: string | undefined;
    duration?: string | undefined;
    indent: string;
  };
  try {
    const parsed = parseArgs({
      args: rawArgs,
      options: {
        static: { type: "boolean", default: false },
        plain: { type: "boolean", default: false },
        boring: { type: "boolean", default: false },
        breathe: { type: "boolean", default: false },
        wizard: { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        yes: { type: "boolean", default: false },
        mode: { type: "string" },
        components: { type: "string" },
        subtitle: { type: "string" },
        duration: { type: "string" },
        indent: { type: "string", default: "  " },
      },
      strict: true,
    });
    values = parsed.values;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (rawArgs.includes("--json")) {
      writeJson({ error: message });
    } else {
      process.stderr.write(`error: ${message}\n`);
    }
    return 2;
  }

  const parsedDuration =
    values.duration !== undefined
      ? Number.parseInt(values.duration, 10)
      : HERO_DEFAULTS.durationMs;

  const durationMs =
    Number.isFinite(parsedDuration) && parsedDuration >= 0
      ? parsedDuration
      : HERO_DEFAULTS.durationMs;

  const subtitle =
    values.subtitle ?? (values.wizard ? "fluctus installer" : undefined);

  if (values.json && !values.wizard) {
    writeJson(buildHeroJson(subtitle));
    return 0;
  }

  const resolvedFlags = values.wizard
    ? resolveWizardFlags({
        mode: values.mode,
        components: values.components,
        yes: values.yes,
        json: values.json,
      })
    : undefined;

  if (resolvedFlags && !resolvedFlags.ok) {
    if (values.json) {
      writeJson({ error: resolvedFlags.error });
    } else {
      process.stderr.write(`error: ${resolvedFlags.error}\n`);
    }
    return 2;
  }

  const color: ColorMode | "auto" = values.plain ? "none" : "auto";
  const hero = createHero({
    durationMs,
    indent: values.indent,
    reducedMotion: values.static,
    color,
    ...(subtitle !== undefined ? { subtitle } : {}),
  });
  const needsPrompts =
    values.wizard &&
    resolvedFlags?.ok &&
    (resolvedFlags.value.mode === undefined ||
      resolvedFlags.value.components === undefined ||
      resolvedFlags.value.confirmed === undefined);

  let breath: HeroBreathHandle | undefined;
  if (!values.json && !values.boring) {
    process.stdout.write("\n");
    if (needsPrompts && !values.static && !values.plain) {
      breath = await hero.mount({ breathe: true });
      if (!breath.active) process.stdout.write("\n");
    } else if (values.breathe && !values.wizard) {
      await hero.play({ breathe: true });
      process.stdout.write("\n");
    } else {
      await hero.play();
      process.stdout.write("\n");
    }
  }

  try {
    if (needsPrompts && breath !== undefined && breath.active) {
      await breath.ready;
    }

    if (values.wizard && resolvedFlags?.ok) {
      let mode = resolvedFlags.value.mode;
      if (mode === undefined) {
        const picked = await select<DemoMode>({
          message: "What do you want to do?",
          indent: values.indent,
          color,
          options: [
            {
              value: "install",
              label: "Install components",
              hint: "recommended",
            },
            { value: "uninstall", label: "Uninstall components" },
          ],
        });
        if (isCancel(picked)) return 130;
        mode = picked;
      }

      let components = resolvedFlags.value.components;
      if (components === undefined) {
        const picked = await multiselect<DemoComponent>({
          message:
            mode === "install"
              ? "Select components to install"
              : "Select components to uninstall",
          indent: values.indent,
          color,
          required: true,
          initialValues: mode === "install" ? ["dock", "battery"] : [],
          options: [
            { value: "dock", label: "dock", hint: "panel integration" },
            { value: "battery", label: "battery", hint: "charge monitor" },
            { value: "glass", label: "glass", hint: "window translucency" },
            { value: "updater", label: "updater", hint: "background updates" },
          ],
        });
        if (isCancel(picked)) return 130;
        components = picked;
      }

      let confirmed = resolvedFlags.value.confirmed;
      if (confirmed === undefined) {
        const picked = await confirm({
          message: `${mode === "install" ? "Install" : "Uninstall"} ${components.join(", ")}?`,
          indent: values.indent,
          color,
          active: mode === "install" ? "Install" : "Uninstall",
          inactive: "Cancel",
        });
        if (isCancel(picked) || !picked) return 130;
        confirmed = picked;
      }

      if (values.json) {
        const result: WizardJsonResult = { mode, components, confirmed };
        writeJson(result);
      }
    }
    return 0;
  } finally {
    breath?.stop();
  }
}

if (import.meta.main) {
  process.exitCode = await main();
}
