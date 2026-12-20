import { describe, expect, test } from "bun:test";
import {
  getHeroFrameLines,
  HERO_HEIGHT,
  renderHeroFrame,
} from "../src/hero.ts";
import {
  playHero,
  startHeroBreathing,
  type HeroStream,
} from "../src/terminal.ts";

function createMockStream(isTTY: boolean): HeroStream & { output: string } {
  const stream = {
    isTTY,
    output: "",
    write(chunk: string): boolean {
      stream.output += chunk;
      return true;
    },
  };
  return stream;
}

describe("hero renderer", () => {
  test("keeps invariant height, starts blank, and settles with no shimmer residue", () => {
    for (const progress of [0, 0.35, 0.7, 1]) {
      expect(getHeroFrameLines({ progress, color: "none" })).toHaveLength(
        HERO_HEIGHT,
      );
      expect(
        getHeroFrameLines({
          progress,
          color: "none",
          subtitle: "fluctus installer",
        }),
      ).toHaveLength(HERO_HEIGHT + 2);
    }

    expect(
      renderHeroFrame({ progress: 0, color: "none" }).replace(/\s/g, ""),
    ).toBe("");
    const settled = renderHeroFrame({ progress: 1, color: "none" });
    expect(settled).not.toMatch(/[·░▒▓]/);
    expect(settled).not.toContain("\x1b[");
  });
});

describe("terminal playback", () => {
  test("prints plain settled frame on non-TTY without cursor escapes", async () => {
    const stream = createMockStream(false);
    await playHero({ stream, color: "auto", env: { COLORTERM: "truecolor" } });
    expect(stream.output).toBe(`${renderHeroFrame({ color: "none" })}\n`);
  });

  test("restores cursor and settles cleanly when playHero is aborted", async () => {
    const stream = createMockStream(true);
    const controller = new AbortController();
    let ticks = 0;
    await playHero({
      stream,
      durationMs: 1000,
      fps: 30,
      color: "none",
      signal: controller.signal,
      sleep: () => {
        ticks += 1;
        controller.abort();
        return Promise.resolve();
      },
      now: () => ticks * 33,
    });

    expect(stream.output.startsWith("\x1b[?25l")).toBe(true);
    expect(stream.output.endsWith("\x1b[?25h")).toBe(true);
    expect(Bun.stripANSI(stream.output)).toContain(
      renderHeroFrame({ progress: 1, color: "none" }),
    );
  });

  test("startHeroBreathing returns immediately, frees raw mode, and settles on stop", async () => {
    const { EventEmitter } = await import("node:events");
    let output = "";
    const mockInput = Object.assign(new EventEmitter(), {
      isTTY: true,
      isRaw: false,
      setRawMode(mode: boolean): void {
        mockInput.isRaw = mode;
      },
    });
    const stream = {
      isTTY: true,
      rows: 40,
      write(chunk: string): boolean {
        output += chunk;
        if (chunk === "\x1b[6n") {
          queueMicrotask(() => {
            mockInput.emit("data", "\x1b[2;1R");
          });
        }
        return true;
      },
    };

    const started = performance.now();
    const handle = await startHeroBreathing({
      stream,
      // UNSAFE-CAST(test-mock): EventEmitter stub implements the Readable subset used by queryCursorRow.
      // Remove if StartHeroBreathingOptions narrows input to Pick<NodeJS.ReadStream, ...>.
      input: mockInput as unknown as NodeJS.ReadStream,
      durationMs: 1500,
      color: "truecolor",
    });

    expect(performance.now() - started).toBeLessThan(200);
    expect(handle.active).toBe(true);
    expect(mockInput.isRaw).toBe(false);
    expect(output).toContain("\x1b[8;1H");

    handle.stop();
    await handle.ready;
    expect(handle.active).toBe(false);
    expect(output.endsWith("\x1b[?25h")).toBe(true);
  });

  test("startHeroBreathing moves to bottom row before scrolling mid-screen", async () => {
    const { EventEmitter } = await import("node:events");
    let output = "";
    const mockInput = Object.assign(new EventEmitter(), {
      isTTY: true,
      isRaw: false,
      paused: false,
      setRawMode(mode: boolean): void {
        mockInput.isRaw = mode;
      },
      pause(): void {
        mockInput.paused = true;
      },
    });
    const stream = {
      isTTY: true,
      rows: 30,
      write(chunk: string): boolean {
        output += chunk;
        if (chunk === "\x1b[6n") {
          queueMicrotask(() => {
            mockInput.emit("data", "\x1b[20;1R");
          });
        }
        return true;
      },
    };

    const handle = await startHeroBreathing({
      stream,
      // UNSAFE-CAST(test-mock): EventEmitter stub implements the Readable subset used by queryCursorRow.
      // Remove if StartHeroBreathingOptions narrows input to Pick<NodeJS.ReadStream, ...>.
      input: mockInput as unknown as NodeJS.ReadStream,
      durationMs: 1000,
      reserveBelow: 10,
      subtitle: "fluctus wizard",
      color: "truecolor",
    });

    // heroHeight=7, neededRows=18, queriedRow=20, termRows=30 => scrollBy=7 from row 30.
    expect(output).toContain("\x1b[30;1H\n\n\n\n\n\n\n");
    expect(output).toContain("\x1b[13;1H");
    expect(mockInput.paused).toBe(true);

    handle.stop();
    await handle.ready;
  });
});
