import {
  ANSI_CURSOR_POS_QUERY,
  ANSI_ERASE_LINE,
  ANSI_HIDE_CURSOR,
  ANSI_RESTORE_CURSOR,
  ANSI_SAVE_CURSOR,
  ANSI_SHOW_CURSOR,
  ANSI_SYNC_END,
  ANSI_SYNC_START,
  resolveColorMode,
  type ColorMode,
} from "./brand.ts";
import {
  getHeroFrameLines,
  HERO_DEFAULTS,
  type BreatheConfig,
  type BreatheDirection,
  type BreatheMode,
  type HeroFrameOptions,
  type HeroStyleOptions,
} from "./hero.ts";

/**
 * Minimal writable stream contract accepted by hero playback helpers.
 */
export interface HeroStream {
  write(chunk: string): boolean;
  isTTY?: boolean | undefined;
  rows?: number | undefined;
}

/**
 * Minimal readable stream contract used to probe cursor row before mounting prompts.
 */
export type HeroInputStream = NodeJS.ReadableStream & {
  isTTY?: boolean;
  isRaw?: boolean;
  setRawMode?: (mode: boolean) => void;
};

export interface ResolvedBreatheConfig {
  mode: BreatheMode;
  direction: BreatheDirection;
  periodMs: number;
  minOpacity: number;
  durationMs?: number | undefined;
  fps: number;
  syncSubtitle: boolean;
}

export interface PlayHeroOptions extends HeroStyleOptions {
  /** Destination stream. Defaults to `process.stdout`. */
  stream?: HeroStream | undefined;
  /** Target frames per second for the intro shimmer/spin. Defaults to `30`. */
  fps?: number | undefined;
  /** Color mode override or `"auto"` detection. Defaults to `"auto"`. */
  color?: ColorMode | "auto" | undefined;
  /** Optional post-intro breathing (`true` for defaults, `false` to disable, or a config object). */
  breathe?: boolean | BreatheConfig | undefined;
  /** When true, prints the settled resting frame immediately without animation. */
  reducedMotion?: boolean | undefined;
  /** Skip the initial shimmer/spin intro and jump straight to settled / breathing. */
  skipIntro?: boolean | undefined;
  /** Optional abort signal to stop playback early and settle immediately. */
  signal?: AbortSignal | undefined;
  /** Environment map used for color auto-detection. Defaults to `process.env`. */
  env?: Readonly<Record<string, string | undefined>> | undefined;
  /** Optional timer override for deterministic tests. */
  sleep?: ((ms: number) => Promise<void>) | undefined;
  /** Optional clock override in milliseconds for deterministic tests. */
  now?: (() => number) | undefined;
}

export interface BreatheHeroOptions extends PlayHeroOptions {
  /** Period of one full breathing cycle in milliseconds. Defaults to `3600`. */
  periodMs?: number | undefined;
  /** Lowest opacity multiplier reached during the trough. Defaults to `0.62`. */
  minOpacity?: number | undefined;
  /** Optional limit for how long to breathe after the intro (omit to run until aborted). */
  holdMs?: number | undefined;
}

export interface HeroBreathHandle {
  /** Stops background breathing and settles the hero back at full opacity. */
  stop(): void;
  /** Whether background breathing is actively updating the terminal. */
  readonly active: boolean;
  /** Current intro progress in `[0, 1]` (returns `1` when inactive or settled). */
  readonly introProgress: number;
  /** Resolves once the intro shimmer/spin finishes (or immediately if stopped/skipped). */
  readonly ready: Promise<void>;
}

export interface StartHeroBreathingOptions extends PlayHeroOptions {
  /** Readable stream used to probe cursor row before prompts start. Defaults to `process.stdin`. */
  input?: HeroInputStream | undefined;
  /** Period of one full breathing cycle in milliseconds. Defaults to `3600`. */
  periodMs?: number | undefined;
  /** Lowest opacity multiplier reached during the trough. Defaults to `0.62`. */
  minOpacity?: number | undefined;
  /** Extra rows to reserve below the hero for prompts so the hero never scrolls. Defaults to `10`. */
  reserveBelow?: number | undefined;
  /** Frame rate for background breathing updates. Defaults to `18`. */
  breatheFps?: number | undefined;
}

export interface HeroInstance {
  /** Readonly snapshot of the configured default options. */
  readonly config: Readonly<StartHeroBreathingOptions>;
  /** Renders a single frame string with optional per-call overrides. */
  render(overrides?: HeroFrameOptions): string;
  /** Renders a single frame as terminal lines with optional per-call overrides. */
  lines(overrides?: HeroFrameOptions): readonly string[];
  /** Plays the intro (and optional bounded/abortable breathing) inline and resolves when done. */
  play(overrides?: PlayHeroOptions): Promise<void>;
  /** Reserves space above prompts, plays intro asynchronously, and breathes until `stop()`. */
  mount(overrides?: StartHeroBreathingOptions): Promise<HeroBreathHandle>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function formatBlock(lines: readonly string[], isRedraw: boolean): string {
  const moveUp =
    isRedraw && lines.length > 1 ? `\x1b[${lines.length - 1}A\r` : "";
  const body = isRedraw
    ? lines.map((line) => `${ANSI_ERASE_LINE}${line}`).join("\n")
    : lines.join("\n");
  return `${moveUp}${body}`;
}

function extractStyleOptions(options: HeroStyleOptions): HeroStyleOptions {
  return {
    ...(options.durationMs !== undefined
      ? { durationMs: options.durationMs }
      : {}),
    ...(options.shimmerFadeMs !== undefined
      ? { shimmerFadeMs: options.shimmerFadeMs }
      : {}),
    ...(options.spinDurationMs !== undefined
      ? { spinDurationMs: options.spinDurationMs }
      : {}),
    ...(options.spinTurns !== undefined
      ? { spinTurns: options.spinTurns }
      : {}),
    ...(options.restingAngle !== undefined
      ? { restingAngle: options.restingAngle }
      : {}),
    ...(options.teeth !== undefined ? { teeth: options.teeth } : {}),
    ...(options.gap !== undefined ? { gap: options.gap } : {}),
    ...(options.indent !== undefined ? { indent: options.indent } : {}),
    ...(options.subtitle !== undefined ? { subtitle: options.subtitle } : {}),
    ...(options.subtitleFadeStart !== undefined
      ? { subtitleFadeStart: options.subtitleFadeStart }
      : {}),
    ...(options.detentPulse !== undefined
      ? { detentPulse: options.detentPulse }
      : {}),
    ...(options.cog !== undefined ? { cog: options.cog } : {}),
  };
}

/**
 * Normalizes a `boolean | BreatheConfig` option into concrete breathing settings.
 */
export function resolveBreatheConfig(
  breathe: boolean | BreatheConfig | undefined,
  fallback: Partial<BreatheConfig> = {},
): ResolvedBreatheConfig | undefined {
  if (breathe === false) return undefined;
  const cfg = typeof breathe === "object" ? breathe : {};
  return {
    mode: cfg.mode ?? fallback.mode ?? HERO_DEFAULTS.breatheMode,
    direction:
      cfg.direction ?? fallback.direction ?? HERO_DEFAULTS.breatheDirection,
    periodMs: Math.max(
      1,
      cfg.periodMs ?? fallback.periodMs ?? HERO_DEFAULTS.breathePeriodMs,
    ),
    minOpacity: Math.max(
      0,
      Math.min(
        1,
        cfg.minOpacity ??
          fallback.minOpacity ??
          HERO_DEFAULTS.breatheMinOpacity,
      ),
    ),
    durationMs: cfg.durationMs ?? fallback.durationMs,
    fps: Math.max(1, cfg.fps ?? fallback.fps ?? HERO_DEFAULTS.breatheFps),
    syncSubtitle:
      cfg.syncSubtitle ??
      fallback.syncSubtitle ??
      HERO_DEFAULTS.breatheSyncSubtitle,
  };
}

function mergeBreatheOption(
  base: boolean | BreatheConfig | undefined,
  override: boolean | BreatheConfig | undefined,
): boolean | BreatheConfig | undefined {
  if (override === undefined) return base;
  if (typeof override === "boolean") return override;
  if (typeof base === "object") return { ...base, ...override };
  return override;
}

function mergePlaybackOptions<T extends StartHeroBreathingOptions>(
  base: StartHeroBreathingOptions,
  override?: T,
): StartHeroBreathingOptions {
  if (!override) return { ...base };
  const cog =
    base.cog || override.cog ? { ...base.cog, ...override.cog } : undefined;
  const breathe = mergeBreatheOption(base.breathe, override.breathe);
  return {
    ...base,
    ...override,
    ...(cog !== undefined ? { cog } : {}),
    ...(breathe !== undefined ? { breathe } : {}),
  };
}

/**
 * Parses a terminal DSR cursor-position response (`\x1b[row;colR`).
 */
export function parseCursorPosition(
  data: string,
): { row: number; col: number } | undefined {
  const esc = "\x1b[";
  const start = data.lastIndexOf(esc);
  if (start === -1) return undefined;
  const end = data.indexOf("R", start + esc.length);
  if (end === -1) return undefined;
  const coords = data.slice(start + esc.length, end).split(";");
  if (coords.length !== 2) return undefined;
  const row = Number.parseInt(coords[0] ?? "", 10);
  const col = Number.parseInt(coords[1] ?? "", 10);
  if (!Number.isFinite(row) || !Number.isFinite(col) || row < 1 || col < 1) {
    return undefined;
  }
  return { row, col };
}

/**
 * Formats an atomic cursor-saved redraw anchored at 1-based terminal `topRow`.
 */
export function formatOverlayBlock(
  topRow: number,
  lines: readonly string[],
): string {
  const body = lines
    .map((line, i) => `\x1b[${topRow + i};1H${ANSI_ERASE_LINE}${line}`)
    .join("");
  return `${ANSI_SYNC_START}${ANSI_SAVE_CURSOR}${body}${ANSI_RESTORE_CURSOR}${ANSI_SYNC_END}`;
}

function queryCursorRow(
  input: HeroInputStream,
  output: HeroStream,
  timeoutMs = 120,
): Promise<number | undefined> {
  const setRawMode = input.setRawMode;
  if (
    input.isTTY !== true ||
    output.isTTY !== true ||
    typeof setRawMode !== "function"
  ) {
    return Promise.resolve(undefined);
  }

  return new Promise((resolve) => {
    const wasRaw = input.isRaw === true;
    let buffer = "";
    let settled = false;

    const cleanup = (): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      input.removeListener("data", onData);
      if (input === process.stdin) {
        process.removeListener("SIGINT", onSigint);
        process.removeListener("SIGTERM", onSigterm);
      }
      setRawMode.call(input, wasRaw);
      if (typeof input.pause === "function") {
        input.pause();
      }
    };

    const onSignal = (sig: NodeJS.Signals): void => {
      cleanup();
      resolve(undefined);
      process.kill(process.pid, sig);
    };
    const onSigint = (): void => onSignal("SIGINT");
    const onSigterm = (): void => onSignal("SIGTERM");

    const onData = (chunk: string | Buffer): void => {
      buffer += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      const pos = parseCursorPosition(buffer);
      if (pos !== undefined) {
        cleanup();
        resolve(pos.row);
      }
    };

    const timer = setTimeout(() => {
      cleanup();
      resolve(undefined);
    }, timeoutMs);

    setRawMode.call(input, true);
    input.on("data", onData);
    if (input === process.stdin) {
      process.once("SIGINT", onSigint);
      process.once("SIGTERM", onSigterm);
    }
    output.write(ANSI_CURSOR_POS_QUERY);
  });
}

async function runInlineLoop(
  options: PlayHeroOptions,
  breatheCfg: ResolvedBreatheConfig | undefined,
): Promise<void> {
  const stream = options.stream ?? process.stdout;
  const isTTY = stream.isTTY === true;
  const color = resolveColorMode({
    color: options.color,
    isTTY,
    env: options.env,
  });
  const introMs =
    options.skipIntro === true
      ? 0
      : Math.max(0, options.durationMs ?? HERO_DEFAULTS.durationMs);
  const fps = Math.max(1, options.fps ?? HERO_DEFAULTS.fps);
  const reducedMotion = options.reducedMotion === true;
  const signal = options.signal;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? (() => performance.now());

  const frameStyle: Omit<HeroFrameOptions, "progress" | "opacity"> = {
    ...extractStyleOptions(options),
    color,
  };

  if (
    !isTTY ||
    reducedMotion ||
    signal?.aborted ||
    (introMs <= 0 && (breatheCfg === undefined || color === "none"))
  ) {
    const settled = getHeroFrameLines({
      ...frameStyle,
      progress: 1,
      opacity: 1,
    });
    stream.write(`${settled.join("\n")}\n`);
    return;
  }

  const introIntervalMs = Math.max(1, Math.round(1000 / fps));
  let cursorRestored = false;
  const restoreCursor = (): void => {
    if (!cursorRestored) {
      cursorRestored = true;
      stream.write(ANSI_SHOW_CURSOR);
    }
  };

  const onSignal = (sig: NodeJS.Signals): void => {
    if (isProcessStdout) {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      process.removeListener("exit", restoreCursor);
    }
    restoreCursor();
    process.kill(process.pid, sig);
  };
  const onSigint = (): void => onSignal("SIGINT");
  const onSigterm = (): void => onSignal("SIGTERM");

  const isProcessStdout = stream === process.stdout;
  if (isProcessStdout) {
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    process.once("exit", restoreCursor);
  }

  try {
    stream.write(ANSI_HIDE_CURSOR);
    const introStart = now();
    let isFirst = true;

    while (!signal?.aborted && introMs > 0) {
      const elapsed = now() - introStart;
      const progress = Math.min(1, elapsed / introMs);
      const lines = getHeroFrameLines({
        ...frameStyle,
        progress,
        opacity: 1,
      });
      stream.write(formatBlock(lines, !isFirst));
      isFirst = false;

      if (progress >= 1) break;
      const remaining = introMs - (now() - introStart);
      if (remaining <= 0) continue;
      await sleep(Math.min(introIntervalMs, remaining));
    }

    if (breatheCfg !== undefined && color !== "none") {
      const breatheIntervalMs = Math.max(1, Math.round(1000 / breatheCfg.fps));
      const breatheStart = now();

      while (!signal?.aborted) {
        const elapsed = now() - breatheStart;
        if (
          breatheCfg.durationMs !== undefined &&
          elapsed >= breatheCfg.durationMs
        ) {
          break;
        }
        const phase = (elapsed / breatheCfg.periodMs) * Math.PI * 2;
        const lines = getHeroFrameLines({
          ...frameStyle,
          progress: 1,
          opacity: 1,
          breathePhase: phase,
          breatheMode: breatheCfg.mode,
          breatheDirection: breatheCfg.direction,
          breatheMinOpacity: breatheCfg.minOpacity,
          breatheSyncSubtitle: breatheCfg.syncSubtitle,
        });
        stream.write(formatBlock(lines, !isFirst));
        isFirst = false;

        const remaining =
          breatheCfg.durationMs !== undefined
            ? breatheCfg.durationMs - (now() - breatheStart)
            : breatheIntervalMs;
        if (remaining <= 0) break;
        await sleep(Math.min(breatheIntervalMs, remaining));
      }
    }

    const settled = getHeroFrameLines({
      ...frameStyle,
      progress: 1,
      opacity: 1,
    });
    stream.write(formatBlock(settled, !isFirst));
    stream.write("\n");
  } finally {
    if (isProcessStdout) {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      process.removeListener("exit", restoreCursor);
    }
    restoreCursor();
  }
}

/**
 * Plays the KOGICAL hero animation inline in the terminal without entering an alt screen.
 * Pass `breathe: true` or a `BreatheConfig` to keep breathing after the intro.
 */
export async function playHero(options: PlayHeroOptions = {}): Promise<void> {
  const breatheCfg =
    options.breathe !== undefined
      ? resolveBreatheConfig(options.breathe)
      : undefined;
  await runInlineLoop(options, breatheCfg);
}

/**
 * Plays the KOGICAL hero inline and breathes after the intro until `signal`
 * aborts or `holdMs` / `breathe.durationMs` elapses.
 */
export async function breatheHero(
  options: BreatheHeroOptions = {},
): Promise<void> {
  const breatheCfg = resolveBreatheConfig(options.breathe ?? true, {
    ...(options.periodMs !== undefined ? { periodMs: options.periodMs } : {}),
    ...(options.minOpacity !== undefined
      ? { minOpacity: options.minOpacity }
      : {}),
    ...(options.holdMs !== undefined ? { durationMs: options.holdMs } : {}),
  });
  await runInlineLoop(options, breatheCfg);
}

/**
 * Reserves room for the hero and prompts, parks the cursor immediately below
 * the hero so prompts mount right away, and plays the shimmer/spin intro
 * asynchronously before transitioning into breathing (unless `breathe: false`).
 *
 * Uses synchronized cursor-saved redraws so prompt input and hero frames never
 * interleave. Call `handle.stop()` in a `finally` block when prompts finish.
 */
export async function startHeroBreathing(
  options: StartHeroBreathingOptions = {},
): Promise<HeroBreathHandle> {
  const stream = options.stream ?? process.stdout;
  const input = options.input ?? process.stdin;
  const isTTY = stream.isTTY === true;
  const color = resolveColorMode({
    color: options.color,
    isTTY,
    env: options.env,
  });
  const introMs =
    options.skipIntro === true
      ? 0
      : Math.max(0, options.durationMs ?? HERO_DEFAULTS.durationMs);
  const introFps = Math.max(1, options.fps ?? HERO_DEFAULTS.fps);
  const reserveBelow = Math.max(0, options.reserveBelow ?? 10);
  const reducedMotion = options.reducedMotion === true;
  const signal = options.signal;
  const now = options.now ?? (() => performance.now());

  const breatheCfg =
    options.breathe === false
      ? undefined
      : resolveBreatheConfig(options.breathe ?? true, {
          ...(options.periodMs !== undefined
            ? { periodMs: options.periodMs }
            : {}),
          ...(options.minOpacity !== undefined
            ? { minOpacity: options.minOpacity }
            : {}),
          ...(options.breatheFps !== undefined
            ? { fps: options.breatheFps }
            : {}),
        });

  const frameStyle: Omit<HeroFrameOptions, "progress" | "opacity"> = {
    ...extractStyleOptions(options),
    color,
  };

  const noopHandle: HeroBreathHandle = {
    stop() {},
    get active() {
      return false;
    },
    get introProgress() {
      return 1;
    },
    ready: Promise.resolve(),
  };

  if (
    !isTTY ||
    reducedMotion ||
    signal?.aborted ||
    (introMs <= 0 && (breatheCfg === undefined || color === "none"))
  ) {
    const settled = getHeroFrameLines({
      ...frameStyle,
      progress: 1,
      opacity: 1,
    });
    stream.write(`${settled.join("\n")}\n`);
    return noopHandle;
  }

  const probeLines = getHeroFrameLines({
    ...frameStyle,
    progress: 1,
    opacity: 1,
  });
  const heroHeight = probeLines.length;
  const neededRows = heroHeight + 1 + reserveBelow;
  const termRows = stream.rows;

  const queriedRow = await queryCursorRow(input, stream);

  if (
    queriedRow === undefined ||
    termRows === undefined ||
    termRows < neededRows
  ) {
    const settled = getHeroFrameLines({
      ...frameStyle,
      progress: 1,
      opacity: 1,
    });
    stream.write(`${settled.join("\n")}\n`);
    return noopHandle;
  }

  // Move to the bottom row before scrolling so newlines actually scroll the
  // viewport instead of advancing through mid-screen rows and overwriting scrollback.
  let topRow = queriedRow;
  if (topRow + neededRows - 1 > termRows) {
    const scrollBy = topRow + neededRows - 1 - termRows;
    stream.write(`\x1b[${termRows};1H${"\n".repeat(scrollBy)}`);
    topRow = Math.max(1, termRows - neededRows + 1);
  }

  // Reserve the hero block immediately (frame 0) and park cursor below for prompts.
  const initialLines = getHeroFrameLines({
    ...frameStyle,
    progress: introMs > 0 ? 0 : 1,
    opacity: 1,
  });
  const reserveBlock = initialLines
    .map((line, i) => `\x1b[${topRow + i};1H${ANSI_ERASE_LINE}${line}`)
    .join("");
  stream.write(
    `${ANSI_SYNC_START}${reserveBlock}\x1b[${topRow + heroHeight + 1};1H${ANSI_SYNC_END}`,
  );

  let resolveReady: (() => void) | undefined;
  let introDone = introMs <= 0;
  const ready = introDone
    ? Promise.resolve()
    : new Promise<void>((resolve) => {
        resolveReady = resolve;
      });

  const markReady = (): void => {
    if (introDone) return;
    introDone = true;
    resolveReady?.();
    resolveReady = undefined;
  };

  let stopped = false;
  const startTime = now();
  const introIntervalMs = Math.max(16, Math.round(1000 / introFps));
  const breatheIntervalMs =
    breatheCfg !== undefined
      ? Math.max(16, Math.round(1000 / breatheCfg.fps))
      : introIntervalMs;
  let lastBreatheDraw = -Infinity;

  const renderFrame = (
    progress: number,
    opacity: number,
    breathePhase?: number,
  ): void => {
    const currentRows = stream.rows;
    if (currentRows !== undefined && currentRows < topRow + heroHeight - 1) {
      return;
    }
    const lines = getHeroFrameLines({
      ...frameStyle,
      progress,
      opacity,
      ...(breatheCfg !== undefined
        ? {
            breatheMode: breatheCfg.mode,
            breatheDirection: breatheCfg.direction,
            breatheMinOpacity: breatheCfg.minOpacity,
            breatheSyncSubtitle: breatheCfg.syncSubtitle,
          }
        : {}),
      ...(breathePhase !== undefined ? { breathePhase } : {}),
    });
    stream.write(formatOverlayBlock(topRow, lines));
  };

  const isProcessStdout = stream === process.stdout;
  let timer: ReturnType<typeof setInterval> | undefined;

  const stop = (): void => {
    if (stopped) return;
    stopped = true;
    if (timer !== undefined) {
      clearInterval(timer);
      timer = undefined;
    }
    if (signal) {
      signal.removeEventListener("abort", onAbort);
    }
    if (isProcessStdout) {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      process.removeListener("exit", onExit);
    }
    markReady();
    renderFrame(1, 1);
    stream.write(ANSI_SHOW_CURSOR);
  };

  const onAbort = (): void => {
    stop();
  };

  const onExit = (): void => {
    stop();
  };

  const onSignal = (sig: NodeJS.Signals): void => {
    stop();
    process.kill(process.pid, sig);
  };
  const onSigint = (): void => onSignal("SIGINT");
  const onSigterm = (): void => onSignal("SIGTERM");

  timer = setInterval(() => {
    if (stopped || signal?.aborted) {
      stop();
      return;
    }
    const elapsed = now() - startTime;
    if (elapsed < introMs) {
      renderFrame(Math.min(1, elapsed / introMs), 1);
      return;
    }

    if (!introDone) {
      renderFrame(1, 1);
      markReady();
      if (breatheCfg === undefined || color === "none") {
        stop();
        return;
      }
      lastBreatheDraw = 0;
      return;
    }

    if (breatheCfg === undefined || color === "none") {
      stop();
      return;
    }

    const breatheElapsed = elapsed - introMs;
    if (
      breatheCfg.durationMs !== undefined &&
      breatheElapsed >= breatheCfg.durationMs
    ) {
      stop();
      return;
    }

    if (breatheElapsed - lastBreatheDraw < breatheIntervalMs) {
      return;
    }
    lastBreatheDraw = breatheElapsed;
    const phase = (breatheElapsed / breatheCfg.periodMs) * Math.PI * 2;
    renderFrame(1, 1, phase);
  }, introIntervalMs);

  if (signal) {
    signal.addEventListener("abort", onAbort, { once: true });
  }
  if (isProcessStdout) {
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    process.once("exit", onExit);
  }

  return {
    stop,
    get active() {
      return !stopped;
    },
    get introProgress() {
      if (stopped || introMs <= 0) return 1;
      return Math.min(1, Math.max(0, (now() - startTime) / introMs));
    },
    ready,
  };
}

/**
 * Creates a reusable, pre-configured hero instance for embedding in another package.
 * Every method accepts per-call overrides that merge cleanly over `defaults`.
 */
export function createHero(
  defaults: StartHeroBreathingOptions = {},
): HeroInstance {
  const frozenDefaults: Readonly<StartHeroBreathingOptions> = {
    ...defaults,
    ...(defaults.cog !== undefined ? { cog: { ...defaults.cog } } : {}),
    ...(typeof defaults.breathe === "object"
      ? { breathe: { ...defaults.breathe } }
      : {}),
  };

  const buildFrameOptions = (
    overrides: HeroFrameOptions = {},
  ): HeroFrameOptions => {
    const style = extractStyleOptions(frozenDefaults);
    const cog =
      style.cog || overrides.cog
        ? { ...style.cog, ...overrides.cog }
        : undefined;
    const color: ColorMode | undefined =
      overrides.color ??
      (frozenDefaults.color !== "auto" ? frozenDefaults.color : undefined);
    return {
      ...style,
      ...overrides,
      ...(cog !== undefined ? { cog } : {}),
      ...(color !== undefined ? { color } : {}),
    };
  };

  return {
    config: frozenDefaults,
    lines(overrides?: HeroFrameOptions): readonly string[] {
      return getHeroFrameLines(buildFrameOptions(overrides));
    },
    render(overrides?: HeroFrameOptions): string {
      return getHeroFrameLines(buildFrameOptions(overrides)).join("\n");
    },
    async play(overrides?: PlayHeroOptions): Promise<void> {
      await playHero(mergePlaybackOptions(frozenDefaults, overrides));
    },
    async mount(
      overrides?: StartHeroBreathingOptions,
    ): Promise<HeroBreathHandle> {
      return startHeroBreathing(
        mergePlaybackOptions(frozenDefaults, overrides),
      );
    },
  };
}
