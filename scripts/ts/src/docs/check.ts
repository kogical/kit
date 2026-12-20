#!/usr/bin/env bun
// Check docs/ against the rules in docs/WRITING.md: size limits, the metadata line,
// relative links, the README index, and stale warnings for covered paths.
//
//   check.ts [repo-root] [--help]
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { die, usage } from "../lib/cli.ts";

export const MAX_FILE_LINES = 100;
// Total for the whole docs/ folder. Roughly 1.3x the initial docs size.
export const MAX_TOTAL_LINES = 200;

const META = /^Verified: (\d{4}-\d{2}-\d{2})(?: · Covers: (.+))?$/;
const BACKTICK_PATH = /`([^`]+)`/g;
const MD_LINK = /\]\(([^)\s]+)\)/g;
const SCHEME = /^[a-z]+:/i;

export interface DocsCheckResult {
  fileCount: number;
  totalLines: number;
  errors: string[];
  warnings: string[];
}

function repoRoot(arg?: string): string {
  if (arg) return path.resolve(arg);
  const out = Bun.spawnSync(["git", "rev-parse", "--show-toplevel"], {
    stdout: "pipe",
    stderr: "ignore",
  });
  if (out.exitCode === 0) {
    const top = out.stdout.toString("utf8").trim();
    if (top) return top;
  }
  return process.cwd();
}

export function lastCommitDate(root: string, relPath: string): string {
  const out = Bun.spawnSync(
    ["git", "log", "-1", "--format=%cs", "--", relPath],
    {
      cwd: root,
      stdout: "pipe",
      stderr: "ignore",
    },
  );
  if (out.exitCode !== 0) return "";
  return out.stdout.toString("utf8").trim();
}

function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

export function checkDocs(
  root: string,
  options?: { maxFileLines?: number; maxTotalLines?: number },
): DocsCheckResult {
  const maxFileLines = options?.maxFileLines ?? MAX_FILE_LINES;
  const maxTotalLines = options?.maxTotalLines ?? MAX_TOTAL_LINES;
  const docsDir = path.join(root, "docs");
  const readmePath = path.join(docsDir, "README.md");

  if (!existsSync(readmePath) || !statSync(readmePath).isFile()) {
    return {
      fileCount: 0,
      totalLines: 0,
      errors: [`${toPosix(path.relative(root, readmePath))} not found`],
      warnings: [],
    };
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const allFiles = Array.from(new Bun.Glob("**/*").scanSync({ cwd: docsDir }))
    .filter((entry) => statSync(path.join(docsDir, entry)).isFile())
    .sort();

  const mdFiles: string[] = [];
  for (const entry of allFiles) {
    const full = path.join(docsDir, entry);
    const rel = toPosix(path.relative(root, full));
    if (path.extname(entry) !== ".md") {
      errors.push(`${rel}: only Markdown belongs in docs/`);
    } else {
      mdFiles.push(entry);
    }
  }

  const readme = readFileSync(readmePath, "utf8");
  let totalLines = 0;

  for (const entry of mdFiles) {
    const full = path.join(docsDir, entry);
    const rel = toPosix(path.relative(root, full));
    const text = readFileSync(full, "utf8");
    const lines = text.replace(/\n+$/, "").split("\n");
    totalLines += lines.length;

    if (lines.length > maxFileLines) {
      errors.push(`${rel}: ${lines.length} lines (max ${maxFileLines})`);
    }

    const metaLine =
      lines.length > 2 && lines[0]?.startsWith("# ") ? lines[2] : undefined;
    const meta = metaLine ? META.exec(metaLine) : null;
    if (!meta) {
      errors.push(
        `${rel}: must start with "# Title", a blank line, then "Verified: YYYY-MM-DD[ · Covers: ...]"`,
      );
    } else {
      const verified = meta[1] ?? "";
      const coversText = meta[2] ?? "";
      for (const match of coversText.matchAll(BACKTICK_PATH)) {
        const covered = match[1];
        if (!covered) continue;
        if (!existsSync(path.join(root, covered))) {
          errors.push(`${rel}: covered path \`${covered}\` does not exist`);
          continue;
        }
        const changed = lastCommitDate(root, covered);
        if (changed && changed > verified) {
          warnings.push(
            `${rel}: \`${covered}\` changed on ${changed}, after the doc was verified (${verified})`,
          );
        }
      }
    }

    for (const match of text.matchAll(MD_LINK)) {
      const target = match[1];
      if (!target) continue;
      const targetPath = target.split("#")[0];
      if (
        targetPath &&
        !SCHEME.test(targetPath) &&
        !existsSync(path.join(path.dirname(full), targetPath))
      ) {
        errors.push(`${rel}: broken link ${target}`);
      }
    }

    const fromReadme = toPosix(entry);
    if (fromReadme !== "README.md" && !readme.includes(`(${fromReadme})`)) {
      errors.push(`${rel}: not linked from docs/README.md`);
    }
  }

  if (totalLines > maxTotalLines) {
    errors.push(`docs/: ${totalLines} lines in total (max ${maxTotalLines})`);
  }

  return { fileCount: mdFiles.length, totalLines, errors, warnings };
}

if (import.meta.main) {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: Bun.argv.slice(2),
      allowPositionals: true,
      options: { help: { type: "boolean", short: "h" } },
    });
  } catch (err) {
    die(err instanceof Error ? err.message : String(err), 2);
  }

  if (parsed.values.help) usage(import.meta.path, 0);
  if (parsed.positionals.length > 1) usage(import.meta.path, 2);

  const root = repoRoot(parsed.positionals[0]);
  const result = checkDocs(root);

  for (const w of result.warnings) {
    process.stderr.write(`warning: ${w}\n`);
  }
  for (const e of result.errors) {
    process.stderr.write(`error: ${e}\n`);
  }
  process.stdout.write(
    `docs-check: ${result.fileCount} files, ${result.totalLines}/${MAX_TOTAL_LINES} lines, ${result.errors.length} errors, ${result.warnings.length} stale warnings\n`,
  );
  process.exit(result.errors.length > 0 ? 1 : 0);
}
