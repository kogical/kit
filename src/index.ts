/**
 * Entry point for `@kogical/kit`.
 *
 * Exports Kogical brand tokens, the configurable KOGICAL hero wordmark with a
 * spinning cog, inline terminal playback, and `@clack/core`-backed prompts.
 */
export const PACKAGE_NAME = "@kogical/kit" as const;

export {
  ANSI_RESET,
  BRAND_COLORS,
  BRAND_RGB,
  fgAnsi,
  hexToRgb,
  LOGO_COLORS,
  mixRgb,
  paint,
  resolveColorMode,
  rgbToAnsi256,
  type BrandColorName,
  type ColorMode,
  type ResolveColorModeOptions,
  type Rgb,
} from "./brand.ts";

export {
  COG_COLS,
  getHeroFrameLines,
  HERO_DEFAULTS,
  HERO_HEIGHT,
  renderCogFrame,
  renderHeroFrame,
  type BreatheConfig,
  type BreatheDirection,
  type BreatheMode,
  type CogGeometryOptions,
  type CogOptions,
  type HeroFrameOptions,
  type HeroStyleOptions,
} from "./hero.ts";

export {
  CANCEL_SYMBOL,
  confirm,
  isCancel,
  multiselect,
  renderConfirmFrame,
  renderMultiSelectFrame,
  renderSelectFrame,
  select,
  type BasePromptOptions,
  type ConfirmPromptOptions,
  type ConfirmRenderState,
  type MultiSelectPromptOptions,
  type MultiSelectRenderState,
  type PromptOption,
  type SelectPromptOptions,
  type SelectRenderState,
} from "./prompts.ts";

export {
  appendLogChunk,
  formatLogViewport,
  runWithLogViewport,
  truncateLine,
  type LogViewportState,
  type LogViewportStatus,
  type RunWithLogViewportOptions,
  type RunWithLogViewportResult,
} from "./runner.ts";

export {
  breatheHero,
  createHero,
  formatOverlayBlock,
  parseCursorPosition,
  playHero,
  resolveBreatheConfig,
  startHeroBreathing,
  type BreatheHeroOptions,
  type HeroBreathHandle,
  type HeroInputStream,
  type HeroInstance,
  type HeroStream,
  type PlayHeroOptions,
  type ResolvedBreatheConfig,
  type StartHeroBreathingOptions,
} from "./terminal.ts";
