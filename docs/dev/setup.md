# Setup and everyday loop

Verified: 2026-12-20 · Covers: `scripts/bash/setup.sh`, `scripts/just`, `.github/workflows/ci.yml`

How to prepare a machine and run the standard checks.

## Tools

Run `scripts/bash/setup.sh` to check that `git`, `bun`, and `just` are installed (pass `--install` to install missing ones).

- Bun is pinned via `packageManager` in `package.json` and `scripts/ts/package.json`; CI reads `package.json` through `oven-sh/setup-bun@v2`.
- `just` is pinned in `.github/workflows/ci.yml`.
- `[install] exact = true` in both `bunfig.toml` files makes `bun add` save exact versions without `^` or `~`.

## Everyday commands

- `just` lists every recipe; `just help <recipe>` explains and runs one.
- `just fmt && just ci` formats the repo, then runs every check CI runs (`lint`, `scripts-lint`, `docs-check`, `test`, `scripts-test`).
- `just build` builds `@kogical/kit` into `dist/` via `bun build --library ./src/index.ts`.
