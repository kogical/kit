# AGENTS.md

This repo holds Kogical's `@kogical/kit` npm package (kogical.com): brand color tokens, the animated KOGICAL hero wordmark, `@clack/core`-backed prompts, and a streaming log viewport.

- Keep this file minimal: only what nearly every agent working here needs. All technical detail goes in `docs/` (start at [docs/README.md](docs/README.md)).
- `CLAUDE.md` is a symlink to `AGENTS.md`, and `.claude/skills` is a symlink to `.agents/skills/`. Edit the real targets, never replace the links.
- Stack: TypeScript on Bun (`bun fmt`, `bun lint`, `bun check`, `bun test`). No `any`; tag every `as unknown as T` or rare `any` with an `UNSAFE-CAST(<scope>)` comment.
- When you touch `docs/`, follow [docs/WRITING.md](docs/WRITING.md). When you change documented behaviour, update or delete the doc in the same commit.
- Before finishing, run `just fmt && just ci` (includes `docs-check` and `scripts/ts` checks).
- Commit messages: conventional commits (`feat:`, `fix:`, `docs:`, `chore:`).
