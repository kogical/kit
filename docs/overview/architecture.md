# Architecture

Verified: 2026-12-20 · Covers: `package.json`, `src`, `tests`, `examples`, `scripts`, `justfile`, `.agents/skills`

How the repository is laid out and which folder owns what.

## Layout

| Path                                           | Role                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/`                                         | Library source only (`index.ts`, `brand.ts`, `hero.ts`, `prompts.ts`, `runner.ts`, `terminal.ts`)      |
| `tests/`                                       | Unit tests for `@kogical/kit`                                                                          |
| `examples/demo.ts`                             | Runnable terminal preview (`bun run examples/demo.ts`; supports `--breathe`, `--wizard`, and `--json`) |
| `package.json`, `tsconfig.json`, `bunfig.toml` | Package config, strict TypeScript settings, and Bun lint/format/install config                         |
| `justfile`, `scripts/just/`                    | Task runner settings and topic recipes (`ts.just`, `scripts.just`, `docs.just`, `release.just`)        |
| `scripts/ts/`                                  | Isolated Bun package for repo tooling (`src/` scripts and `tests/` mirroring each topic)               |
| `scripts/bash/setup.sh`                        | Fresh-machine tool checker and optional installer (the only shell script in the repo)                  |
| `.agents/skills/`, `skills-lock.json`          | Pinned project agent skills; `.claude/skills` symlinks here                                            |
| `AGENTS.md`                                    | Agent entry instructions; `CLAUDE.md` symlinks here                                                    |
| `docs/`                                        | Short topic documentation validated by `just docs-check`                                               |

## Things to know

- `scripts/ts/` keeps its own `package.json`, `tsconfig.json`, `bunfig.toml`, and `bun.lock` so tooling dependencies stay separate from `@kogical/kit`.
- Root `bunfig.toml` excludes `.agents/`, `.claude/`, and `scripts/ts/` from linting and formatting so pinned upstream skills are never rewritten.
- `CLAUDE.md` and `.claude/skills` are symlinks committed as mode `120000`; always edit `AGENTS.md` and `.agents/skills/`.
- `bun check` replaces `tsc`, so `typescript` is intentionally omitted from `package.json`.
