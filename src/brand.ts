/**
 * Kogical brand color tokens and ANSI color helpers.
 *
 * Values match `brand/tokens/kogical.json` in `kogical-dot-github`.
 */
export const BRAND_COLORS = {
  canvas: "#000000",
  surface: "#0b0e12",
  well: "#050709",
  line: "#1a2027",
  lineStrong: "#354250",
  ink: "#eef2f5",
  inkSoft: "#a1aebc",
  inkMuted: "#7d8d9e",
  cobalt: "#5b9cf6",
  detent: "#2dd4bf",
} as const;

export const LOGO_COLORS = {
  blue: "#5b9cf6",
  light: "#e6edf3",
  dark: "#0e1114",
} as const;

export type BrandColorName = keyof typeof BRAND_COLORS;
export type Rgb = readonly [r: number, g: number, b: number];
export type ColorMode = "truecolor" | "ansi256" | "none";

export const ANSI_RESET = "\x1b[0m";
export const ANSI_HIDE_CURSOR = "\x1b[?25l";
export const ANSI_SHOW_CURSOR = "\x1b[?25h";
export const ANSI_ERASE_LINE = "\x1b[2K";
export const ANSI_SAVE_CURSOR = "\x1b7";
export const ANSI_RESTORE_CURSOR = "\x1b8";
export const ANSI_SYNC_START = "\x1b[?2026h";
export const ANSI_SYNC_END = "\x1b[?2026l";
export const ANSI_CURSOR_POS_QUERY = "\x1b[6n";

export function hexToRgb(hex: string): Rgb {
  const normalized = hex.startsWith("#") ? hex.slice(1) : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new RangeError(`Expected a 6-digit hex color, got "${hex}"`);
  }
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return [r, g, b];
}

export const BRAND_RGB: Readonly<Record<BrandColorName, Rgb>> = {
  canvas: hexToRgb(BRAND_COLORS.canvas),
  surface: hexToRgb(BRAND_COLORS.surface),
  well: hexToRgb(BRAND_COLORS.well),
  line: hexToRgb(BRAND_COLORS.line),
  lineStrong: hexToRgb(BRAND_COLORS.lineStrong),
  ink: hexToRgb(BRAND_COLORS.ink),
  inkSoft: hexToRgb(BRAND_COLORS.inkSoft),
  inkMuted: hexToRgb(BRAND_COLORS.inkMuted),
  cobalt: hexToRgb(BRAND_COLORS.cobalt),
  detent: hexToRgb(BRAND_COLORS.detent),
};

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t));
  return [
    clampByte(a[0] + (b[0] - a[0]) * k),
    clampByte(a[1] + (b[1] - a[1]) * k),
    clampByte(a[2] + (b[2] - a[2]) * k),
  ];
}

/**
 * Maps an RGB color to the closest xterm 256-color palette index (6x6x6 cube or grayscale ramp).
 */
export function rgbToAnsi256([r, g, b]: Rgb): number {
  const cubeChannel = (value: number): number => Math.round((value / 255) * 5);
  const cr = cubeChannel(r);
  const cg = cubeChannel(g);
  const cb = cubeChannel(b);
  const cubeIndex = 16 + 36 * cr + 6 * cg + cb;

  const cubeLevel = (index: number): number =>
    index === 0 ? 0 : 55 + index * 40;
  const cubeDist =
    (r - cubeLevel(cr)) ** 2 +
    (g - cubeLevel(cg)) ** 2 +
    (b - cubeLevel(cb)) ** 2;

  const grayFloat = (r * 0.299 + g * 0.587 + b * 0.114 - 8) / 10;
  const grayStep = Math.max(0, Math.min(23, Math.round(grayFloat)));
  const grayVal = 8 + grayStep * 10;
  const grayDist = (r - grayVal) ** 2 + (g - grayVal) ** 2 + (b - grayVal) ** 2;

  return grayDist < cubeDist ? 232 + grayStep : cubeIndex;
}

export function fgAnsi(rgb: Rgb, mode: ColorMode): string {
  if (mode === "none") return "";
  if (mode === "ansi256") return `\x1b[38;5;${rgbToAnsi256(rgb)}m`;
  return `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m`;
}

export function paint(text: string, rgb: Rgb, mode: ColorMode): string {
  if (mode === "none" || text.length === 0) return text;
  return `${fgAnsi(rgb, mode)}${text}${ANSI_RESET}`;
}

export interface ResolveColorModeOptions {
  color?: ColorMode | "auto" | undefined;
  isTTY?: boolean | undefined;
  env?: Readonly<Record<string, string | undefined>> | undefined;
}

export function resolveColorMode(
  options: ResolveColorModeOptions = {},
): ColorMode {
  const requested = options.color ?? "auto";
  if (requested !== "auto") return requested;

  const env = options.env ?? process.env;
  if (env.NO_COLOR !== undefined && env.NO_COLOR !== "") return "none";
  if (env.TERM === "dumb") return "none";
  if (options.isTTY === false) return "none";

  const colorTerm = (env.COLORTERM ?? "").toLowerCase();
  if (colorTerm.includes("truecolor") || colorTerm.includes("24bit")) {
    return "truecolor";
  }
  const term = (env.TERM ?? "").toLowerCase();
  if (
    term.includes("kitty") ||
    term.includes("ghostty") ||
    term.includes("wezterm")
  ) {
    return "truecolor";
  }
  if (term.includes("256color")) {
    return "ansi256";
  }
  return "ansi256";
}
