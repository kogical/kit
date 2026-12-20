# Setup and everyday loop

Verified: 2026-12-20 · Covers: `scripts/bash/setup.sh`, `scripts/just`, `.github/workflows/ci.yml`, `.github/workflows/publish.yml`

How to prepare a machine and run the standard checks.

## Tools

Run `scripts/bash/setup.sh` to check that `git`, `bun`, and `just` are installed (pass `--install` to install missing ones).

- Bun is pinned via `packageManager` in `package.json` and `scripts/ts/package.json`; CI installs via `oven-sh/setup-bun@v2`, runs `bun upgrade` for bleeding-edge 1.5 fixes, and caches `~/.bun/install/cache` across both lockfiles.
- `just` is pinned in `.github/workflows/ci.yml` and `.github/workflows/publish.yml`.
- `[install] exact = true` in both `bunfig.toml` files makes `bun add` save exact versions without `^` or `~`.

## Everyday commands

- `just` lists every recipe; `just help <recipe>` explains and runs one.
- `just fmt && just ci` formats the repo, then runs every check CI runs (`lint`, `scripts-lint`, `docs-check`, `test`, `scripts-test`, `build`).
- `just build` builds `@kogical/kit` into `dist/` via `bun build --library ./src/index.ts`.

## Publishing

- `.github/workflows/publish.yml` runs only on pushed semver tags (`vX.Y.Z`), validates the tag via `just verify-tag`, runs `just ci`, and publishes `./dist` with `npm@latest --provenance` (prereleases publish under their first identifier tag or `next`, not `latest`).
- `bun publish` is intentionally not used in CI: Bun 1.5 does not support npm OIDC Trusted Publishing and rejects `--provenance` and `"provenance": true` in `publishConfig`.
- Keep `NPM_TOKEN` and `NODE_AUTH_TOKEN` unset in the publish workflow so `npm` uses OIDC Trusted Publishing.
