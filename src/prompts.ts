import {
  CANCEL_SYMBOL,
  ConfirmPrompt,
  isCancel,
  MultiSelectPrompt,
  SelectPrompt,
  type State,
} from "@clack/core";
import type { Readable, Writable } from "node:stream";
import {
  ANSI_SHOW_CURSOR,
  BRAND_RGB,
  paint,
  resolveColorMode,
  type ColorMode,
} from "./brand.ts";

export { CANCEL_SYMBOL, isCancel };

/**
 * Single choice item shared by `select` and `multiselect` prompts.
 */
export interface PromptOption<T> {
  value: T;
  label: string;
  hint?: string | undefined;
  disabled?: boolean | undefined;
}

export interface BasePromptOptions {
  /** Prompt heading shown next to the status glyph. */
  message: string;
  /** Leading prefix printed on every line (defaults to `"  "`). */
  indent?: string | undefined;
  /** Color mode override or `"auto"` detection. Defaults to `"auto"`. */
  color?: ColorMode | "auto" | undefined;
  /** Input stream (defaults to `process.stdin`). */
  input?: Readable | undefined;
  /** Output stream (defaults to `process.stdout`). */
  output?: Writable | undefined;
  /** Optional abort signal to cancel the prompt programmatically. */
  signal?: AbortSignal | undefined;
}

export interface SelectPromptOptions<T> extends BasePromptOptions {
  options: readonly PromptOption<T>[];
  initialValue?: T | undefined;
}

export interface MultiSelectPromptOptions<T> extends BasePromptOptions {
  options: readonly PromptOption<T>[];
  initialValues?: readonly T[] | undefined;
  required?: boolean | undefined;
  cursorAt?: T | undefined;
}

export interface ConfirmPromptOptions extends BasePromptOptions {
  initialValue?: boolean | undefined;
  active?: string | undefined;
  inactive?: string | undefined;
}

function statusSymbol(state: State, mode: ColorMode): string {
  if (state === "submit") return paint("◆", BRAND_RGB.detent, mode);
  if (state === "cancel") return paint("■", BRAND_RGB.lineStrong, mode);
  if (state === "error") return paint("▲", BRAND_RGB.cobalt, mode);
  return paint("◆", BRAND_RGB.cobalt, mode);
}

function rail(mode: ColorMode, strong = true): string {
  return paint("│", strong ? BRAND_RGB.lineStrong : BRAND_RGB.line, mode);
}

function corner(mode: ColorMode): string {
  return paint("└", BRAND_RGB.lineStrong, mode);
}

function labelForOption<T>(
  options: readonly PromptOption<T>[],
  value: T | undefined,
): string {
  const match = options.find((opt) => opt.value === value);
  return match ? match.label : String(value ?? "");
}

function isTTYWritable(stream: Writable): boolean {
  return "isTTY" in stream && stream.isTTY === true;
}

function isTTYReadable(stream: Readable): stream is NodeJS.ReadStream {
  return (
    "isTTY" in stream &&
    stream.isTTY === true &&
    "setRawMode" in stream &&
    typeof stream.setRawMode === "function"
  );
}

/**
 * Guards raw-mode prompts against leaving stdin stuck in raw mode or the
 * cursor hidden on SIGINT (a known edge case under Bun and `bun compile`).
 */
async function withRawModeGuard<T>(
  input: Readable,
  output: Writable,
  run: () => Promise<T>,
): Promise<T> {
  const isProcessStdin = input === process.stdin;
  const restore = (): void => {
    if (isTTYReadable(input)) {
      input.setRawMode(false);
    }
    if (isTTYWritable(output)) {
      output.write(ANSI_SHOW_CURSOR);
    }
  };

  const onSignal = (signal: NodeJS.Signals): void => {
    process.removeListener("SIGINT", onSigint);
    process.removeListener("SIGTERM", onSigterm);
    process.removeListener("exit", restore);
    restore();
    process.kill(process.pid, signal);
  };
  const onSigint = (): void => onSignal("SIGINT");
  const onSigterm = (): void => onSignal("SIGTERM");

  if (isProcessStdin) {
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    process.once("exit", restore);
  }

  try {
    return await run();
  } finally {
    if (isProcessStdin) {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      process.removeListener("exit", restore);
    }
    restore();
  }
}

export interface SelectRenderState<T> {
  state: State;
  cursor: number;
  value: T | undefined;
  options: readonly PromptOption<T>[];
  message: string;
  indent: string;
  color: ColorMode;
}

export function renderSelectFrame<T>(view: SelectRenderState<T>): string {
  const { state, cursor, value, options, message, indent, color } = view;
  const head = `${indent}${statusSymbol(state, color)}  ${paint(message, BRAND_RGB.ink, color)}`;

  if (state === "submit") {
    const selected = paint(
      labelForOption(options, value),
      BRAND_RGB.inkMuted,
      color,
    );
    return `${head}\n${indent}${rail(color, false)}  ${selected}`;
  }

  if (state === "cancel") {
    return `${head}\n${indent}${rail(color, false)}  ${paint("canceled", BRAND_RGB.inkMuted, color)}`;
  }

  const lines = [head, `${indent}${rail(color)}`];

  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    if (!opt) continue;
    const active = i === cursor;
    const marker = opt.disabled
      ? paint("·", BRAND_RGB.lineStrong, color)
      : active
        ? paint("›", BRAND_RGB.cobalt, color)
        : paint(" ", BRAND_RGB.line, color);
    const labelColor = opt.disabled
      ? BRAND_RGB.lineStrong
      : active
        ? BRAND_RGB.ink
        : BRAND_RGB.inkSoft;
    const hint =
      active && opt.hint
        ? `  ${paint(opt.hint, BRAND_RGB.inkMuted, color)}`
        : "";
    lines.push(
      `${indent}${rail(color)}  ${marker} ${paint(opt.label, labelColor, color)}${hint}`,
    );
  }

  lines.push(
    `${indent}${corner(color)}  ${paint("up/down move   enter select", BRAND_RGB.inkMuted, color)}`,
  );
  return lines.join("\n");
}

export interface MultiSelectRenderState<T> {
  state: State;
  cursor: number;
  values: readonly T[];
  options: readonly PromptOption<T>[];
  message: string;
  error: string;
  indent: string;
  color: ColorMode;
}

export function renderMultiSelectFrame<T>(
  view: MultiSelectRenderState<T>,
): string {
  const { state, cursor, values, options, message, error, indent, color } =
    view;
  const head = `${indent}${statusSymbol(state, color)}  ${paint(message, BRAND_RGB.ink, color)}`;

  if (state === "submit") {
    const summary =
      values.length === 0
        ? "none"
        : values.map((v) => labelForOption(options, v)).join(", ");
    return `${head}\n${indent}${rail(color, false)}  ${paint(summary, BRAND_RGB.inkMuted, color)}`;
  }

  if (state === "cancel") {
    return `${head}\n${indent}${rail(color, false)}  ${paint("canceled", BRAND_RGB.inkMuted, color)}`;
  }

  const selectedSet = new Set<T>(values);
  const lines = [head, `${indent}${rail(color)}`];

  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    if (!opt) continue;
    const active = i === cursor;
    const checked = selectedSet.has(opt.value);

    const arrow = active ? paint("›", BRAND_RGB.cobalt, color) : " ";
    const box = opt.disabled
      ? paint("[ ]", BRAND_RGB.lineStrong, color)
      : checked
        ? paint("[x]", BRAND_RGB.cobalt, color)
        : paint("[ ]", active ? BRAND_RGB.inkSoft : BRAND_RGB.inkMuted, color);
    const labelColor = opt.disabled
      ? BRAND_RGB.lineStrong
      : active
        ? BRAND_RGB.ink
        : checked
          ? BRAND_RGB.inkSoft
          : BRAND_RGB.inkMuted;
    const hint =
      active && opt.hint
        ? `  ${paint(opt.hint, BRAND_RGB.inkMuted, color)}`
        : "";
    lines.push(
      `${indent}${rail(color)}  ${arrow} ${box} ${paint(opt.label, labelColor, color)}${hint}`,
    );
  }

  const footer =
    state === "error" && error.length > 0
      ? paint(error, BRAND_RGB.cobalt, color)
      : paint(
          "up/down move   space toggle   enter confirm",
          BRAND_RGB.inkMuted,
          color,
        );
  lines.push(`${indent}${corner(color)}  ${footer}`);
  return lines.join("\n");
}

export interface ConfirmRenderState {
  state: State;
  value: boolean | undefined;
  active: string;
  inactive: string;
  message: string;
  indent: string;
  color: ColorMode;
}

export function renderConfirmFrame(view: ConfirmRenderState): string {
  const { state, value, active, inactive, message, indent, color } = view;
  const head = `${indent}${statusSymbol(state, color)}  ${paint(message, BRAND_RGB.ink, color)}`;

  if (state === "submit") {
    const chosen = value === true ? active : inactive;
    return `${head}\n${indent}${rail(color, false)}  ${paint(chosen, BRAND_RGB.inkMuted, color)}`;
  }

  if (state === "cancel") {
    return `${head}\n${indent}${rail(color, false)}  ${paint("canceled", BRAND_RGB.inkMuted, color)}`;
  }

  const yes =
    value === true
      ? `${paint("›", BRAND_RGB.cobalt, color)} ${paint(active, BRAND_RGB.ink, color)}`
      : `  ${paint(active, BRAND_RGB.inkMuted, color)}`;
  const no =
    value === false
      ? `${paint("›", BRAND_RGB.cobalt, color)} ${paint(inactive, BRAND_RGB.ink, color)}`
      : `  ${paint(inactive, BRAND_RGB.inkMuted, color)}`;

  return [
    head,
    `${indent}${rail(color)}`,
    `${indent}${rail(color)}  ${yes}   ${no}`,
    `${indent}${corner(color)}  ${paint("left/right switch   enter confirm", BRAND_RGB.inkMuted, color)}`,
  ].join("\n");
}

function toClackOptions<T>(
  options: readonly PromptOption<T>[],
): { value: T; disabled?: boolean }[] {
  return options.map((opt) =>
    opt.disabled !== undefined
      ? { value: opt.value, disabled: opt.disabled }
      : { value: opt.value },
  );
}

/**
 * Interactive single-select prompt backed by `@clack/core`.
 */
export async function select<T>(
  options: SelectPromptOptions<T>,
): Promise<T | typeof CANCEL_SYMBOL> {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const indent = options.indent ?? "  ";
  const color = resolveColorMode({
    color: options.color,
    isTTY: isTTYWritable(output),
  });
  const items = options.options;
  const clackItems = toClackOptions(items);

  const prompt = new SelectPrompt<{ value: T; disabled?: boolean }>({
    options: clackItems,
    input,
    output,
    ...(options.initialValue !== undefined
      ? { initialValue: options.initialValue }
      : {}),
    ...(options.signal !== undefined ? { signal: options.signal } : {}),
    render() {
      return renderSelectFrame({
        state: this.state,
        cursor: this.cursor,
        value: this.value,
        options: items,
        message: options.message,
        indent,
        color,
      });
    },
  });

  const result = await withRawModeGuard(input, output, () => prompt.prompt());
  if (isCancel(result) || result === undefined) return CANCEL_SYMBOL;
  return result;
}

/**
 * Interactive multi-select checkbox prompt backed by `@clack/core`.
 */
export async function multiselect<T>(
  options: MultiSelectPromptOptions<T>,
): Promise<T[] | typeof CANCEL_SYMBOL> {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const indent = options.indent ?? "  ";
  const color = resolveColorMode({
    color: options.color,
    isTTY: isTTYWritable(output),
  });
  const items = options.options;
  const clackItems = toClackOptions(items);

  const prompt = new MultiSelectPrompt<{ value: T; disabled?: boolean }>({
    options: clackItems,
    required: options.required ?? false,
    input,
    output,
    ...(options.initialValues !== undefined
      ? { initialValues: options.initialValues }
      : {}),
    ...(options.cursorAt !== undefined ? { cursorAt: options.cursorAt } : {}),
    ...(options.signal !== undefined ? { signal: options.signal } : {}),
    render() {
      return renderMultiSelectFrame({
        state: this.state,
        cursor: this.cursor,
        values: this.value ?? [],
        options: items,
        message: options.message,
        error: this.error,
        indent,
        color,
      });
    },
  });

  const result = await withRawModeGuard(input, output, () => prompt.prompt());
  if (isCancel(result) || result === undefined) return CANCEL_SYMBOL;
  return result;
}

/**
 * Interactive confirm prompt backed by `@clack/core`.
 */
export async function confirm(
  options: ConfirmPromptOptions,
): Promise<boolean | typeof CANCEL_SYMBOL> {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const indent = options.indent ?? "  ";
  const active = options.active ?? "Yes";
  const inactive = options.inactive ?? "No";
  const color = resolveColorMode({
    color: options.color,
    isTTY: isTTYWritable(output),
  });

  const prompt = new ConfirmPrompt({
    active,
    inactive,
    initialValue: options.initialValue ?? true,
    input,
    output,
    ...(options.signal !== undefined ? { signal: options.signal } : {}),
    render() {
      return renderConfirmFrame({
        state: this.state,
        value: this.value,
        active,
        inactive,
        message: options.message,
        indent,
        color,
      });
    },
  });

  const result = await withRawModeGuard(input, output, () => prompt.prompt());
  if (isCancel(result) || result === undefined) return CANCEL_SYMBOL;
  return result;
}
