# Bump package.json version, commit, and tag (calls scripts/ts/src/release/bump.ts)
[group('release')]
bump target *flags:
    bun scripts/ts/src/release/bump.ts {{target}} {{flags}}

# Verify a release tag matches package.json and print its npm dist-tag
[group('release')]
verify-tag tag="":
    bun scripts/ts/src/release/verify-tag.ts {{tag}}
