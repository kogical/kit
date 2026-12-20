# Validate docs/ structure, headers, links, index, and freshness
[group('docs')]
docs-check:
    bun scripts/ts/src/docs/check.ts
