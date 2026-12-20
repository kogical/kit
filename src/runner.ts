import {
  ANSI_ERASE_LINE,
  ANSI_HIDE_CURSOR,
  ANSI_SHOW_CURSOR,
  ANSI_SYNC_END,
  ANSI_SYNC_START,
  BRAND_RGB,
  paint,
  resolveColorMode,
  type ColorMode,
} from "./brand.ts";

const SPINNER_FRAMES = ["◐", "◓", "◑", "◒"] as const;

export type LogViewportStatus = "running" | "ok" | "error";

export interface LogViewportState {
  label: string;
  lines: readonly string[];
  maxLines: number;
  maxCols: number;
  elapsedMs: number;
  status: LogViewportStatus;
  exitCode?: number | undefined;
  spinnerIndex?: number | undefined;
  collapseOnSuccess?: boolean | undefined;
  indent: string;
  color: ColorMode;
}

export interface RunWithLogViewportOptions {
  /** Command argv array (e.g. `["just", "dock", "update", "restart=yes"]`). */
  command: readonly string[];
  /** Human-readable label shown in the viewport header. Defaults to joined argv. */
  label?: string | undefined;
  /** Working directory for the spawned process. */
  cwd?: string | undefined;
  /** Environment variables for the spawned process. */
  env?: Readonly<Record<string, string | undefined>> | undefined;
  /** Number of scrolling log lines visible while running. Defaults to `6`. */
  maxLines?: number | undefined;
  /** Maximum lines kept in memory for the error tail. Defaults to `200`. */
  maxHistory?: number | undefined;
  /** Number of captured lines printed below the header when exit code is non-zero. Defaults to `25`. */
  errorTailLines?: number | undefined;
  /** Collapse succeeded output to the last summary line. Set `false` to keep full output (e.g. `doctor`). */
  collapseOnSuccess?: boolean | undefined;
  /** Leading prefix printed on every line. Defaults to `"  "`. */
  indent?: string | undefined;
  /** Color mode override or `"auto"` detection. Defaults to `"auto"`. */
  color?: ColorMode | "auto" | undefined;
  /** Target redraw rate while running. Defaults to `12`. */
  fps?: number | undefined;
  /** Optional abort signal to terminate the child process early. */
  signal?: AbortSignal | undefined;
  /** Destination stream (defaults to `process.stdout`). */
  output?:
    (NodeJS.WritableStream & { isTTY?: boolean; columns?: number }) | undefined;
}

export interface RunWithLogViewportResult {
  exitCode: number;
  elapsedMs: number;
  lines: readonly string[];
}

function formatElapsed(elapsedMs: number): string {
  return `${(Math.max(0, elapsedMs) / 1000).toFixed(1)}s`;
}

/**
 * Truncates a single line by display column width so wide characters never wrap
 * and break the fixed viewport height.
 */
export function truncateLine(text: string, maxCols: number): string {
  if (maxCols <= 0) return "";
  if (Bun.stringWidth(text) <= maxCols) return text;
  if (maxCols === 1) return "…";
  const budget = maxCols - 1;
  let width = 0;
  let out = "";
  for (const ch of text) {
    const chWidth = Bun.stringWidth(ch);
    if (width + chWidth > budget) break;
    out += ch;
    width += chWidth;
  }
  return `${out}…`;
}

/**
 * Applies a raw stdout/stderr chunk to a line buffer, stripping ANSI escapes
 * and honoring `\r` progress-line overwrites (like `ninja`, `cmake`, `cargo`).
 */
export function appendLogChunk(
  buffer: readonly string[],
  chunk: string,
  maxHistory = 200,
): string[] {
  const clean = Bun.stripANSI(chunk).replace(/\r\n/g, "\n");
  const next = buffer.length === 0 ? [""] : [...buffer];
  const segments = clean.split("\n");

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i] ?? "";
    const lastCr = seg.lastIndexOf("\r");
    if (i === 0) {
      const idx = next.length - 1;
      next[idx] =
        lastCr >= 0 ? seg.slice(lastCr + 1) : `${next[idx] ?? ""}${seg}`;
    } else {
      next.push(lastCr >= 0 ? seg.slice(lastCr + 1) : seg);
    }
  }

  const limit = Math.max(1, maxHistory);
  return next.length > limit ? next.slice(next.length - limit) : next;
}

function visibleLines(lines: readonly string[]): string[] {
  let end = lines.length;
  while (end > 0 && (lines[end - 1] ?? "").trim().length === 0) {
    end -= 1;
  }
  return lines.slice(0, end);
}

/**
 * Formats the active, succeeded, or failed state of a streaming command viewport.
 */
export function formatLogViewport(state: LogViewportState): string[] {
  const {
    label,
    maxLines,
    maxCols,
    elapsedMs,
    status,
    exitCode,
    indent,
    color,
  } = state;
  const elapsed = formatElapsed(elapsedMs);
  const contentWidth = Math.max(10, maxCols - indent.length - 4);
  const trimmedLines = visibleLines(state.lines);

  if (status === "ok") {
    if (state.collapseOnSuccess === false && trimmedLines.length > 0) {
      const out = [
        `${indent}${paint("◆", BRAND_RGB.detent, color)}  ${paint(label, BRAND_RGB.ink, color)}  ${paint(elapsed, BRAND_RGB.inkMuted, color)}`,
      ];
      for (const line of trimmedLines) {
        out.push(
          `${indent}${paint("│", BRAND_RGB.line, color)}  ${paint(truncateLine(line, contentWidth), BRAND_RGB.inkSoft, color)}`,
        );
      }
      return out;
    }
    const summary = trimmedLines.at(-1) ?? "done";
    return [
      `${indent}${paint("◆", BRAND_RGB.detent, color)}  ${paint(label, BRAND_RGB.ink, color)}  ${paint(elapsed, BRAND_RGB.inkMuted, color)}`,
      `${indent}${paint("│", BRAND_RGB.line, color)}  ${paint(truncateLine(summary, contentWidth), BRAND_RGB.inkMuted, color)}`,
    ];
  }

  if (status === "error") {
    const codeLabel = exitCode !== undefined ? `exit ${exitCode}, ` : "";
    const out = [
      `${indent}${paint("▲", BRAND_RGB.cobalt, color)}  ${paint(label, BRAND_RGB.ink, color)}  ${paint(`failed (${codeLabel}${elapsed})`, BRAND_RGB.cobalt, color)}`,
    ];
    for (const line of trimmedLines) {
      out.push(
        `${indent}${paint("│", BRAND_RGB.lineStrong, color)}  ${paint(truncateLine(line, contentWidth), BRAND_RGB.inkSoft, color)}`,
      );
    }
    return out;
  }

  const spinner =
    SPINNER_FRAMES[(state.spinnerIndex ?? 0) % SPINNER_FRAMES.length] ?? "◐";
  const tail = trimmedLines.slice(-maxLines);
  const out = [
    `${indent}${paint(spinner, BRAND_RGB.cobalt, color)}  ${paint(label, BRAND_RGB.ink, color)}`,
  ];

  for (let i = 0; i < maxLines; i++) {
    const raw = tail[i];
    const text =
      raw !== undefined
        ? paint(truncateLine(raw, contentWidth), BRAND_RGB.inkMuted, color)
        : "";
    out.push(`${indent}${paint("│", BRAND_RGB.lineStrong, color)}  ${text}`);
  }

  out.push(
    `${indent}${paint("└", BRAND_RGB.lineStrong, color)}  ${paint(`running (${elapsed})`, BRAND_RGB.inkMuted, color)}`,
  );
  return out;
}

function isIncompleteEscape(tail: string): boolean {
  if (tail.length === 1) return true; // Lone ESC
  const second = tail[1];
  if (second === "[") {
    // CSI sequence is complete once a final byte in 0x40..0x7E arrives.
    for (let i = 2; i < tail.length; i++) {
      const code = tail.charCodeAt(i);
      if (code >= 0x40 && code <= 0x7e) return false;
    }
    return true;
  }
  if (second === "]") {
    // OSC sequence ends with BEL (\x07) or ST (\x1b\\).
    return !tail.includes("\x07") && !tail.includes("\x1b\\");
  }
  return false;
}

function splitIncompleteTail(text: string): [ready: string, pending: string] {
  const escIdx = text.lastIndexOf("\x1b");
  if (escIdx !== -1 && isIncompleteEscape(text.slice(escIdx))) {
    return [text.slice(0, escIdx), text.slice(escIdx)];
  }
  if (text.endsWith("\r")) {
    return [text.slice(0, -1), "\r"];
  }
  return [text, ""];
}

async function pumpStream(
  stream: ReadableStream<Uint8Array>,
  onChunk: (text: string) => void,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        const combined = pending + decoder.decode(value, { stream: true });
        const [ready, tail] = splitIncompleteTail(combined);
        pending = tail;
        if (ready.length > 0) onChunk(ready);
      }
    }
    const rest = pending + decoder.decode();
    if (rest.length > 0) onChunk(rest);
  } finally {
    reader.releaseLock();
  }
}

function writeViewport(
  output: NodeJS.WritableStream,
  lines: readonly string[],
  prevHeight: number,
): number {
  const moveUp =
    prevHeight > 1 ? `\x1b[${prevHeight - 1}A\r` : prevHeight === 1 ? "\r" : "";
  const body =
    prevHeight > 0
      ? lines.map((line) => `${ANSI_ERASE_LINE}${line}`).join("\n")
      : lines.join("\n");
  const clearBelow = prevHeight > lines.length ? "\x1b[J" : "";
  output.write(
    `${ANSI_SYNC_START}${moveUp}${body}${clearBelow}${ANSI_SYNC_END}`,
  );
  return lines.length;
}

/**
 * Spawns a command and streams its stdout/stderr live into a fixed-height
 * Kogical-styled viewport that collapses on success or prints the error tail on failure.
 *
 * Non-TTY outputs inherit stdout/stderr directly without cursor escapes.
 */
export async function runWithLogViewport(
  options: RunWithLogViewportOptions,
): Promise<RunWithLogViewportResult> {
  const output = options.output ?? process.stdout;
  const isTTY = output.isTTY === true;
  const label = options.label ?? options.command.join(" ");
  const indent = options.indent ?? "  ";
  const maxLines = Math.max(1, options.maxLines ?? 6);
  const maxHistory = Math.max(maxLines, options.maxHistory ?? 200);
  const errorTailLines = Math.max(1, options.errorTailLines ?? 25);
  const collapseOnSuccess = options.collapseOnSuccess !== false;
  const color = resolveColorMode({ color: options.color, isTTY });
  const intervalMs = Math.max(
    16,
    Math.round(1000 / Math.max(1, options.fps ?? 12)),
  );
  const start = performance.now();

  const spawnBase = {
    ...(options.cwd !== undefined ? { cwd: options.cwd } : {}),
    ...(options.env !== undefined ? { env: { ...options.env } } : {}),
  };

  const signal = options.signal;

  if (!isTTY) {
    const proc = Bun.spawn([...options.command], {
      ...spawnBase,
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
    });
    const onAbort = (): void => {
      try {
        proc.kill();
      } catch {
        // Process may already have exited.
      }
    };
    if (signal?.aborted) {
      onAbort();
    } else if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }
    try {
      const exitCode = await proc.exited;
      return { exitCode, elapsedMs: performance.now() - start, lines: [] };
    } finally {
      signal?.removeEventListener("abort", onAbort);
    }
  }

  const proc = Bun.spawn([...options.command], {
    ...spawnBase,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });

  let buffer: string[] = [];
  let spinnerIndex = 0;
  let prevHeight = 0;
  let cursorRestored = false;

  const restoreCursor = (): void => {
    if (!cursorRestored) {
      cursorRestored = true;
      output.write(ANSI_SHOW_CURSOR);
    }
  };

  const killChild = (): void => {
    try {
      proc.kill();
    } catch {
      // Process may already have exited.
    }
  };

  const isProcessStdout = output === process.stdout;
  const onSignal = (sig: NodeJS.Signals): void => {
    if (isProcessStdout) {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      process.removeListener("exit", restoreCursor);
    }
    killChild();
    restoreCursor();
    process.kill(process.pid, sig);
  };
  const onSigint = (): void => onSignal("SIGINT");
  const onSigterm = (): void => onSignal("SIGTERM");

  if (signal?.aborted) {
    killChild();
  } else if (signal) {
    signal.addEventListener("abort", killChild, { once: true });
  }

  if (isProcessStdout) {
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    process.once("exit", restoreCursor);
  }

  const draw = (status: LogViewportStatus, exitCode?: number): void => {
    const cols =
      typeof output.columns === "number" && output.columns > 0
        ? output.columns
        : 80;
    const shownLines =
      status === "error"
        ? visibleLines(buffer).slice(-errorTailLines)
        : status === "ok" && !collapseOnSuccess
          ? visibleLines(buffer)
          : buffer;
    const rendered = formatLogViewport({
      label,
      lines: shownLines,
      maxLines,
      maxCols: cols,
      elapsedMs: performance.now() - start,
      status,
      exitCode,
      spinnerIndex,
      collapseOnSuccess,
      indent,
      color,
    });
    prevHeight = writeViewport(output, rendered, prevHeight);
  };

  const onChunk = (text: string): void => {
    buffer = appendLogChunk(buffer, text, maxHistory);
  };

  output.write(ANSI_HIDE_CURSOR);
  draw("running");

  const timer = setInterval(() => {
    spinnerIndex += 1;
    draw("running");
  }, intervalMs);

  let exitCode = 1;
  try {
    const [stdoutDone, stderrDone, code] = await Promise.all([
      pumpStream(proc.stdout, onChunk),
      pumpStream(proc.stderr, onChunk),
      proc.exited,
    ]);
    void stdoutDone;
    void stderrDone;
    exitCode = code;
  } finally {
    clearInterval(timer);
    signal?.removeEventListener("abort", killChild);
    if (isProcessStdout) {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      process.removeListener("exit", restoreCursor);
    }
    draw(exitCode === 0 ? "ok" : "error", exitCode);
    output.write("\n");
    restoreCursor();
  }

  return {
    exitCode,
    elapsedMs: performance.now() - start,
    lines: visibleLines(buffer),
  };
}
