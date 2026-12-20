import {
  ANSI_RESET,
  BRAND_RGB,
  fgAnsi,
  mixRgb,
  type ColorMode,
  type Rgb,
} from "./brand.ts";

/**
 * Row height of the KOGICAL hero wordmark in terminal lines.
 */
export const HERO_HEIGHT = 5;

/**
 * Column width of the procedural cog glyph replacing the letter O.
 */
export const COG_COLS = 12;

export const HERO_DEFAULTS = {
  durationMs: 1500,
  shimmerFadeMs: 450,
  fps: 30,
  spinTurns: 1.25,
  teeth: 8,
  gap: 2,
  restingAngle: Math.PI / 8,
  subtitleFadeStart: 0.55,
  breathePeriodMs: 3600,
  breatheMinOpacity: 0.62,
  breatheFps: 18,
  breatheMode: "wave",
  breatheDirection: "ltr",
  breatheSyncSubtitle: true,
} as const;

export type BreatheMode = "wave" | "pulse";
export type BreatheDirection = "ltr" | "rtl";

/**
 * Optional configuration for the post-intro breathing animation.
 */
export interface BreatheConfig {
  /** `"wave"` glides a diagonal crest across the wordmark; `"pulse"` dims uniformly. */
  mode?: BreatheMode | undefined;
  /** Direction of the breathing wave when `mode` is `"wave"`. Defaults to `"ltr"`. */
  direction?: BreatheDirection | undefined;
  /** Duration of one full breathing cycle in milliseconds. Defaults to `3600`. */
  periodMs?: number | undefined;
  /** Lowest opacity multiplier reached in the trough (`[0, 1]`). Defaults to `0.62`. */
  minOpacity?: number | undefined;
  /** Optional limit for how long to breathe after the intro (omit to run until stopped/aborted). */
  durationMs?: number | undefined;
  /** Target frame rate for breathing updates. Defaults to `18`. */
  fps?: number | undefined;
  /** Whether the subtitle breathes along with the wordmark. Defaults to `true`. */
  syncSubtitle?: boolean | undefined;
}

/**
 * Optional geometry tuning for the procedural 12x5 spur-gear cog.
 */
export interface CogGeometryOptions {
  outerRadius?: number | undefined;
  rootRadius?: number | undefined;
  boreRadius?: number | undefined;
  hubRadius?: number | undefined;
  toothBaseWidth?: number | undefined;
  toothTipWidth?: number | undefined;
  aspect?: number | undefined;
}

const QUAD_CHARS = [
  " ",
  "▘",
  "▝",
  "▀",
  "▖",
  "▌",
  "▞",
  "▛",
  "▗",
  "▚",
  "▐",
  "▜",
  "▄",
  "▙",
  "▟",
  "█",
] as const;

const QUAD_SUBPIXELS = [
  [0, 0, 1],
  [1, 0, 2],
  [0, 1, 4],
  [1, 1, 8],
] as const;

// Fraunces-inspired uppercase serif glyphs rendered with 2x2 Unicode quadrants.
const LETTERS: Readonly<Record<string, readonly string[]>> = {
  K: ["▜█▛ ▜█▛", " █▌▗█▘ ", " █▛█▙  ", " █▌▝█▙ ", "▟█▙ ▟█▙"],
  G: [" ▄█▀█▄ ", "▟▛  ▝█▘", "█▌ ▗▄▄▄", "▜▙  ▜█▘", " ▀█▄█▀ "],
  I: ["▜█▛", " █ ", " █ ", " █ ", "▟█▙"],
  C: [" ▄█▀█▄ ", "▟▛  ▝█▘", "█▌     ", "▜▙  ▗█▖", " ▀█▄█▀ "],
  A: ["  ▗█▖  ", "  █▐█  ", " ▐▙▄█▌ ", " █  ▐█ ", "▟█▌ ██▙"],
  L: ["▜█▛   ", " █    ", " █    ", " █  ▟▌", "▟█▙▟█▌"],
};

const WORDMARK_SEQUENCE = ["K", "COG", "G", "I", "C", "A", "L"] as const;

const SPECULAR_INK: Rgb = [255, 255, 255];
const DEEP_COBALT: Rgb = mixRgb(BRAND_RGB.surface, BRAND_RGB.cobalt, 0.28);

export interface CogOptions extends CogGeometryOptions {
  angle?: number | undefined;
  cols?: number | undefined;
  rows?: number | undefined;
  teeth?: number | undefined;
}

/**
 * Shared visual and timing configuration for the KOGICAL hero wordmark.
 */
export interface HeroStyleOptions {
  /** Total intro shimmer/spin duration in milliseconds. Defaults to `1500`. */
  durationMs?: number | undefined;
  /** How long each cell takes to shimmer from dot/shade to settled glyph. Defaults to `450`. */
  shimmerFadeMs?: number | undefined;
  /** Cog spin duration in milliseconds. Defaults to `durationMs`. */
  spinDurationMs?: number | undefined;
  /** Number of full revolutions the cog completes before locking into detent. */
  spinTurns?: number | undefined;
  /** Final resting angle of the cog in radians. Defaults to `Math.PI / 8` (22.5°). */
  restingAngle?: number | undefined;
  /** Number of teeth on the cog. Defaults to `8`. */
  teeth?: number | undefined;
  /** Space columns between glyphs. Defaults to `2`. */
  gap?: number | undefined;
  /** Leading prefix printed on every line (for example `"  "`). */
  indent?: string | undefined;
  /** Optional muted line rendered below the wordmark after a blank spacer line. */
  subtitle?: string | undefined;
  /** Normalized intro progress `[0, 1]` where the subtitle begins fading in. Defaults to `0.55`. */
  subtitleFadeStart?: number | undefined;
  /** Whether to flash a subtle teal detent glint on the cog as it locks in. Defaults to `true`. */
  detentPulse?: boolean | undefined;
  /** Fine-grained cog SDF geometry overrides. */
  cog?: CogGeometryOptions | undefined;
}

export interface HeroFrameOptions extends HeroStyleOptions {
  /** Animation progress in `[0, 1]`. Defaults to `1` (settled resting frame). */
  progress?: number | undefined;
  /** Output color encoding. Defaults to `"truecolor"`. */
  color?: ColorMode | undefined;
  /** Luminance multiplier in `[0, 1]` blended toward `canvas`. Defaults to `1`. */
  opacity?: number | undefined;
  /** Optional phase in radians for the post-intro breathing animation. */
  breathePhase?: number | undefined;
  /** Breathing style (`"wave"` or `"pulse"`). Defaults to `"wave"`. */
  breatheMode?: BreatheMode | undefined;
  /** Direction for wave breathing (`"ltr"` or `"rtl"`). Defaults to `"ltr"`. */
  breatheDirection?: BreatheDirection | undefined;
  /** Lowest opacity multiplier reached in the breathing trough. Defaults to `0.62`. */
  breatheMinOpacity?: number | undefined;
  /** Whether the subtitle breathes along with the wordmark. Defaults to `true`. */
  breatheSyncSubtitle?: boolean | undefined;
}

function clamp01(value: number): number {
  if (Number.isNaN(value) || value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function easeOutQuad(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv;
}

function cellHash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function isInsideCog(
  x: number,
  y: number,
  angle: number,
  teeth: number,
  outerR: number,
  rootR: number,
  boreR: number,
  hubR: number,
  baseHalf: number,
  tipHalf: number,
): boolean {
  const r = Math.hypot(x, y);
  if (hubR > 0 && r <= hubR) return true;
  if (r < boreR || r > outerR) return false;
  if (r <= rootR) return true;
  const sector = (2 * Math.PI) / teeth;
  const theta = Math.atan2(y, x) - angle + sector / 2;
  const local = (((theta % sector) + sector) % sector) - sector / 2;
  if (Math.cos(local) <= 0) return false;
  const span = Math.max(0.0001, outerR - rootR);
  const u = (r - rootR) / span;
  const halfWidth = baseHalf + (tipHalf - baseHalf) * u;
  return Math.abs(Math.sin(local)) * r <= halfWidth;
}

/**
 * Renders a procedural rotating spur gear as solid 2x2 Unicode quadrants
 * matching the stroke weight of the Fraunces-style wordmark glyphs.
 */
export function renderCogFrame(options: CogOptions = {}): readonly string[] {
  const angle = options.angle ?? HERO_DEFAULTS.restingAngle;
  const cols = options.cols ?? COG_COLS;
  const rows = options.rows ?? HERO_HEIGHT;
  const teeth = options.teeth ?? HERO_DEFAULTS.teeth;
  const outerR = options.outerRadius ?? 0.99;
  const rootR = options.rootRadius ?? 0.66;
  const boreR = options.boreRadius ?? 0.4;
  const hubR = options.hubRadius ?? 0.13;
  const baseHalf = options.toothBaseWidth ?? 0.15;
  const tipHalf = options.toothTipWidth ?? 0.1;
  const aspect = options.aspect ?? 2.3;

  const lines: string[] = [];

  for (let row = 0; row < rows; row++) {
    let line = "";
    for (let col = 0; col < cols; col++) {
      let mask = 0;
      for (const [dx, dy, bit] of QUAD_SUBPIXELS) {
        const sx = (col * 2 + dx + 0.5 - cols) / cols;
        const sy = ((row * 2 + dy + 0.5 - rows) * aspect) / cols;
        if (
          isInsideCog(
            sx,
            sy,
            angle,
            teeth,
            outerR,
            rootR,
            boreR,
            hubR,
            baseHalf,
            tipHalf,
          )
        ) {
          mask |= bit;
        }
      }
      line += QUAD_CHARS[mask] ?? " ";
    }
    lines.push(line);
  }

  return lines;
}

interface ShimmerCell {
  char: string;
  rgb: Rgb;
}

function shimmerLetterCell(target: string, local: number): ShimmerCell {
  if (local <= 0) {
    if (local > -0.22) return { char: "·", rgb: BRAND_RGB.line };
    return { char: " ", rgb: BRAND_RGB.canvas };
  }
  if (local < 0.28) {
    return {
      char: "░",
      rgb: mixRgb(BRAND_RGB.line, BRAND_RGB.lineStrong, local / 0.28),
    };
  }
  if (local < 0.56) {
    return {
      char: "▒",
      rgb: mixRgb(
        BRAND_RGB.lineStrong,
        BRAND_RGB.inkMuted,
        (local - 0.28) / 0.28,
      ),
    };
  }
  if (local < 0.78) {
    const k = (local - 0.56) / 0.22;
    return {
      char: "▓",
      rgb: mixRgb(BRAND_RGB.inkMuted, SPECULAR_INK, k * 0.72),
    };
  }
  const settle = (local - 0.78) / 0.22;
  return {
    char: target,
    rgb: mixRgb(SPECULAR_INK, BRAND_RGB.ink, settle),
  };
}

function shimmerCogCell(
  target: string,
  local: number,
  detentPulse: number,
): ShimmerCell {
  const baseCobalt = mixRgb(BRAND_RGB.cobalt, BRAND_RGB.detent, detentPulse);
  if (local <= 0) {
    if (local > -0.24) return { char: "·", rgb: BRAND_RGB.line };
    return { char: " ", rgb: BRAND_RGB.canvas };
  }
  if (local < 0.26) {
    return {
      char: "░",
      rgb: mixRgb(BRAND_RGB.line, DEEP_COBALT, local / 0.26),
    };
  }
  if (local < 0.54) {
    return {
      char: "▒",
      rgb: mixRgb(DEEP_COBALT, BRAND_RGB.cobalt, (local - 0.26) / 0.28),
    };
  }
  if (local < 0.76) {
    const k = (local - 0.54) / 0.22;
    return {
      char: "▓",
      rgb: mixRgb(BRAND_RGB.cobalt, BRAND_RGB.detent, k * 0.85),
    };
  }
  const settle = (local - 0.76) / 0.24;
  const glint = mixRgb(BRAND_RGB.detent, SPECULAR_INK, 0.35);
  return {
    char: target,
    rgb: mixRgb(glint, baseCobalt, settle),
  };
}

function colorEqual(a: Rgb | undefined, b: Rgb): boolean {
  if (!a) return false;
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function flushRun(mode: ColorMode, text: string, rgb: Rgb | undefined): string {
  if (text.length === 0) return "";
  if (mode === "none" || !rgb) return text;
  return `${fgAnsi(rgb, mode)}${text}`;
}

function renderSubtitleLine(
  subtitle: string,
  progress: number,
  color: ColorMode,
  indent: string,
  opacity: number,
  fadeStart: number,
): string {
  if (subtitle.length === 0) return "";
  const span = Math.max(0.05, 0.95 - fadeStart);
  const alpha = clamp01((progress - fadeStart) / span) * opacity;
  if (alpha <= 0) return "";
  if (color === "none") {
    return alpha >= 0.4 ? `${indent}${subtitle}` : "";
  }
  const rgb = mixRgb(BRAND_RGB.canvas, BRAND_RGB.inkMuted, alpha);
  return `${indent}${fgAnsi(rgb, color)}${subtitle}${ANSI_RESET}`;
}

/**
 * Returns the exact terminal lines for a single frame of the KOGICAL hero.
 * Line count is invariant across `progress` so inline redraws never shift layout.
 */
export function getHeroFrameLines(
  options: HeroFrameOptions = {},
): readonly string[] {
  const progress = clamp01(options.progress ?? 1);
  const color = options.color ?? "truecolor";
  const durationMs = Math.max(
    1,
    options.durationMs ?? HERO_DEFAULTS.durationMs,
  );
  const shimmerFadeMs = Math.max(
    1,
    options.shimmerFadeMs ?? HERO_DEFAULTS.shimmerFadeMs,
  );
  const spinDurationMs = options.spinDurationMs;
  const spinTurns = options.spinTurns ?? HERO_DEFAULTS.spinTurns;
  const teeth = options.teeth ?? HERO_DEFAULTS.teeth;
  const gap = Math.max(0, options.gap ?? HERO_DEFAULTS.gap);
  const indent = options.indent ?? "";
  const restingAngle = options.restingAngle ?? HERO_DEFAULTS.restingAngle;
  const subtitleFadeStart = Math.max(
    0,
    Math.min(0.9, options.subtitleFadeStart ?? HERO_DEFAULTS.subtitleFadeStart),
  );
  const enableDetentPulse = options.detentPulse !== false;
  const opacity = clamp01(options.opacity ?? 1);
  const breathePhase = options.breathePhase;
  const breatheMode = options.breatheMode ?? HERO_DEFAULTS.breatheMode;
  const breatheDirection =
    options.breatheDirection ?? HERO_DEFAULTS.breatheDirection;
  const breatheMinOpacity = clamp01(
    options.breatheMinOpacity ?? HERO_DEFAULTS.breatheMinOpacity,
  );
  const breatheSyncSubtitle =
    options.breatheSyncSubtitle ?? HERO_DEFAULTS.breatheSyncSubtitle;

  // Map per-cell fade duration into the normalized sweep so progress=0 is blank
  // and progress=1 settles every cell completely.
  const fadeFraction = Math.max(
    0.08,
    Math.min(0.95, shimmerFadeMs / durationMs),
  );
  const shimmerWindow = fadeFraction / 0.6;
  const shimmerSpread = 0.85;
  const shimmerOffset = Math.max(
    0.18,
    0.23 * shimmerWindow + shimmerSpread * 0.07,
  );
  const shimmerScale = shimmerSpread * 1.07 + shimmerOffset + shimmerWindow;

  const spinProgress =
    spinDurationMs !== undefined
      ? spinDurationMs <= 0
        ? 1
        : clamp01((progress * durationMs) / spinDurationMs)
      : progress;
  const eased = easeOutQuad(spinProgress);
  const angle = restingAngle - (1 - eased) * spinTurns * Math.PI * 2;
  const cogRows = renderCogFrame({ ...options.cog, angle, teeth });

  const spacer = " ".repeat(gap);
  const settled = progress >= 1;

  // Brief detent flash on the cog mechanism as it settles into alignment.
  const detentPulse =
    enableDetentPulse && !settled && spinProgress > 0.72 && spinProgress < 0.96
      ? Math.sin(((spinProgress - 0.72) / 0.24) * Math.PI) * 0.55
      : 0;

  const rawRows: { chars: string; isCog: boolean[] }[] = [];
  let maxWidth = 0;

  for (let row = 0; row < HERO_HEIGHT; row++) {
    let chars = "";
    const isCog: boolean[] = [];

    for (let i = 0; i < WORDMARK_SEQUENCE.length; i++) {
      if (i > 0) {
        chars += spacer;
        for (let s = 0; s < gap; s++) isCog.push(false);
      }
      const token = WORDMARK_SEQUENCE[i];
      if (!token) continue;
      if (token === "COG") {
        const segment = cogRows[row] ?? "";
        chars += segment;
        for (let c = 0; c < segment.length; c++) isCog.push(true);
      } else {
        const glyph = LETTERS[token];
        const segment = glyph?.[row] ?? "";
        chars += segment;
        for (let c = 0; c < segment.length; c++) isCog.push(false);
      }
    }

    if (chars.length > maxWidth) maxWidth = chars.length;
    rawRows.push({ chars, isCog });
  }

  const output: string[] = [];
  const denomX = Math.max(1, maxWidth - 1);
  const denomY = Math.max(1, HERO_HEIGHT - 1);

  for (let row = 0; row < HERO_HEIGHT; row++) {
    const entry = rawRows[row];
    if (!entry) {
      output.push("");
      continue;
    }

    let line = indent;
    let runText = "";
    let runRgb: Rgb | undefined;
    let wroteAnsi = false;

    for (let col = 0; col < entry.chars.length; col++) {
      const target = entry.chars[col] ?? " ";
      if (target === " ") {
        if (runRgb !== undefined) {
          line += flushRun(color, runText, runRgb);
          if (color !== "none") wroteAnsi = true;
          runText = "";
          runRgb = undefined;
        }
        runText += " ";
        continue;
      }

      const cogCell = entry.isCog[col] === true;
      let cell: ShimmerCell;

      if (settled) {
        cell = {
          char: target,
          rgb: cogCell ? BRAND_RGB.cobalt : BRAND_RGB.ink,
        };
      } else {
        const jitter = (cellHash(col, row) - 0.5) * 0.14;
        const wave = (col / denomX) * 0.78 + (row / denomY) * 0.22 + jitter;
        const local =
          (progress * shimmerScale - wave * shimmerSpread - shimmerOffset) /
          shimmerWindow;
        cell = cogCell
          ? shimmerCogCell(target, local, detentPulse)
          : shimmerLetterCell(target, local);
      }

      let cellOpacity = opacity;
      if (settled && breathePhase !== undefined) {
        const crest =
          breatheMode === "pulse"
            ? 0.5 + 0.5 * Math.cos(breathePhase)
            : (() => {
                const rawPos = (col / denomX) * 0.86 + (row / denomY) * 0.14;
                const pos = breatheDirection === "rtl" ? 1 - rawPos : rawPos;
                return 0.5 + 0.5 * Math.cos(pos * Math.PI * 2 - breathePhase);
              })();
        cellOpacity *= breatheMinOpacity + (1 - breatheMinOpacity) * crest;
      }

      if (color !== "none" && cellOpacity < 1) {
        cell = {
          char: cell.char,
          rgb: mixRgb(BRAND_RGB.canvas, cell.rgb, cellOpacity),
        };
      }

      if (cell.char === " ") {
        if (runRgb !== undefined) {
          line += flushRun(color, runText, runRgb);
          if (color !== "none") wroteAnsi = true;
          runText = "";
          runRgb = undefined;
        }
        runText += " ";
        continue;
      }

      if (colorEqual(runRgb, cell.rgb)) {
        runText += cell.char;
      } else {
        if (runText.length > 0) {
          line += flushRun(color, runText, runRgb);
          if (color !== "none" && runRgb !== undefined) wroteAnsi = true;
        }
        runText = cell.char;
        runRgb = cell.rgb;
      }
    }

    if (runText.length > 0) {
      line += flushRun(color, runText, runRgb);
      if (color !== "none" && runRgb !== undefined) wroteAnsi = true;
    }

    if (wroteAnsi) {
      line += ANSI_RESET;
    }

    output.push(line);
  }

  if (options.subtitle !== undefined) {
    let subtitleOpacity = opacity;
    if (settled && breathePhase !== undefined && breatheSyncSubtitle) {
      const crest =
        breatheMode === "pulse"
          ? 0.5 + 0.5 * Math.cos(breathePhase)
          : 0.5 + 0.5 * Math.cos(0.5 * Math.PI * 2 - breathePhase);
      subtitleOpacity *= breatheMinOpacity + (1 - breatheMinOpacity) * crest;
    }
    output.push("");
    output.push(
      renderSubtitleLine(
        options.subtitle,
        progress,
        color,
        indent,
        subtitleOpacity,
        subtitleFadeStart,
      ),
    );
  }

  return output;
}

/**
 * Renders a single frame of the KOGICAL hero wordmark as a newline-joined string.
 */
export function renderHeroFrame(options: HeroFrameOptions = {}): string {
  return getHeroFrameLines(options).join("\n");
}
