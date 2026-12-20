#!/usr/bin/env bun
// Bump the version in package.json, commit, and tag it (vX.Y.Z).
//
//   bump.ts <patch|minor|major|X.Y.Z[-pre]> [--dry-run] [--no-commit] [--no-tag] [--push] [--help]
import path from "node:path";
import { parseArgs } from "node:util";
import { die, need, ROOT, usage } from "../lib/cli.ts";

const SEMVER_RE =
  /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function isValidSemver(value: string): boolean {
  return SEMVER_RE.test(value);
}

export function computeNextVersion(current: string, bump: string): string {
  const match = SEMVER_RE.exec(current);
  if (!match) {
    throw new Error(`Invalid current version "${current}"`);
  }

  if (bump === "patch" || bump === "minor" || bump === "major") {
    const major = Number.parseInt(match[1] ?? "0", 10);
    const minor = Number.parseInt(match[2] ?? "0", 10);
    const patch = Number.parseInt(match[3] ?? "0", 10);
    if (bump === "major") return `${major + 1}.0.0`;
    if (bump === "minor") return `${major}.${minor + 1}.0`;
    return `${major}.${minor}.${patch + 1}`;
  }

  const normalized = bump.startsWith("v") ? bump.slice(1) : bump;
  if (!isValidSemver(normalized)) {
    throw new Error(
      `Invalid bump target "${bump}" (expected patch, minor, major, or X.Y.Z)`,
    );
  }
  return normalized;
}

/**
 * Matches `.github/workflows/publish.yml` npm dist-tag selection.
 */
export function computeDistTag(version: string): string {
  const match = SEMVER_RE.exec(version);
  if (!match) {
    throw new Error(`Invalid semver version "${version}"`);
  }
  const prerelease = match[4];
  if (!prerelease) return "latest";
  const firstId = prerelease.split(".")[0] ?? "";
  return /^[A-Za-z]/.test(firstId) ? firstId : "next";
}

export function updatePackageVersion(
  rawJson: string,
  nextVersion: string,
): string {
  if (!isValidSemver(nextVersion)) {
    throw new Error(`Invalid semver version "${nextVersion}"`);
  }
  const parsed: unknown = JSON.parse(rawJson);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("package.json root must be a JSON object");
  }
  const updated = rawJson.replace(
    /("version"\s*:\s*")([^"]*)(")/,
    `$1${nextVersion}$3`,
  );
  if (updated === rawJson && !rawJson.includes(`"${nextVersion}"`)) {
    throw new Error('Could not locate "version" field in package.json');
  }
  return updated;
}

function runGit(args: string[]): string {
  const result = Bun.spawnSync(["git", ...args], {
    cwd: ROOT,
    stdout: "pipe",
    stderr: "pipe",
  });
  if (result.exitCode !== 0) {
    const stderr = new TextDecoder().decode(result.stderr).trim();
    die(`git ${args.join(" ")} failed${stderr ? `: ${stderr}` : ""}`);
  }
  return new TextDecoder().decode(result.stdout).trim();
}

if (import.meta.main) {
  let parsedArgs: ReturnType<typeof parseArgs>;
  try {
    parsedArgs = parseArgs({
      args: Bun.argv.slice(2),
      options: {
        help: { type: "boolean", short: "h", default: false },
        "dry-run": { type: "boolean", default: false },
        "no-commit": { type: "boolean", default: false },
        "no-tag": { type: "boolean", default: false },
        push: { type: "boolean", default: false },
      },
      allowPositionals: true,
      strict: true,
    });
  } catch (err) {
    die(err instanceof Error ? err.message : String(err), 2);
  }
  const { values, positionals } = parsedArgs;

  if (values.help) usage(import.meta.path, 0);
  const target = positionals[0];
  if (!target || positionals.length !== 1) usage(import.meta.path, 2);

  const pkgPath = path.join(ROOT, "package.json");
  const rawPkg = await Bun.file(pkgPath).text();
  const parsed: unknown = JSON.parse(rawPkg);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("version" in parsed) ||
    typeof parsed.version !== "string"
  ) {
    die("package.json is missing a string version field");
  }

  const current = parsed.version;
  let next: string;
  try {
    next = computeNextVersion(current, target);
  } catch (err) {
    die(err instanceof Error ? err.message : String(err));
  }

  if (next === current) {
    die(`package.json is already at version ${current}`);
  }

  const tag = `v${next}`;
  const distTag = computeDistTag(next);
  const willCommit = !values["no-commit"];
  const willTag = willCommit && !values["no-tag"];
  const pushArgs = ["push", "origin", "HEAD", ...(willTag ? [tag] : [])];

  if (values["dry-run"]) {
    process.stdout.write(
      `dry-run: ${current} -> ${next} (tag: ${tag}, dist-tag: ${distTag})\n`,
    );
    if (willCommit)
      process.stdout.write(`dry-run: git commit "chore: release ${tag}"\n`);
    if (willTag) process.stdout.write(`dry-run: git tag -a ${tag} -m ${tag}\n`);
    if (values.push)
      process.stdout.write(`dry-run: git ${pushArgs.join(" ")}\n`);
    process.exit(0);
  }

  if (willCommit || willTag || values.push) {
    need(["git"]);
  }

  if (willCommit) {
    const dirty = runGit(["status", "--porcelain"]);
    if (dirty.length > 0) {
      die("working tree is dirty; commit or stash changes before bumping");
    }
  }

  if (willTag) {
    const existing = runGit(["tag", "--list", tag]);
    if (existing.length > 0) {
      die(`tag ${tag} already exists`);
    }
  }

  const updated = updatePackageVersion(rawPkg, next);
  await Bun.write(pkgPath, updated);

  if (willCommit) {
    runGit(["add", "package.json"]);
    runGit(["commit", "-m", `chore: release ${tag}`]);
  }
  if (willTag) {
    runGit(["tag", "-a", tag, "-m", tag]);
  }
  if (values.push) {
    runGit(pushArgs);
  }

  process.stdout.write(
    `${current} -> ${next} (${tag}, dist-tag: ${distTag})\n`,
  );
}
