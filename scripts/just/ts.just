# Format the TypeScript package and scripts
[group('ts')]
fmt: scripts-fmt
    bun fmt

# Check formatting, lint, type-check, scripts, and docs
[group('ts')]
lint: scripts-lint docs-check
    bun install --frozen-lockfile --silent
    bun fmt --check
    bun lint --max-warnings=0
    bun check

# Run package and script tests
[group('ts')]
test: scripts-test
    bun test --path-ignore-patterns "scripts/**"

# Build the @kogical/kit package for publishing
[group('ts')]
build:
    bun -e "import { rmSync } from 'node:fs'; rmSync('dist', { recursive: true, force: true });"
    bun build --library ./src/index.ts

# Everything CI runs
[group('ts')]
ci: lint test build
