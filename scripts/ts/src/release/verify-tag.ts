#!/usr/bin/env bun
// Check that a git tag (arg or GITHUB_REF_NAME) is valid semver matching package.json.
//
//   verify-tag.ts [vX.Y.Z[-pre]] [--help]
import path from "node:path";
import { parseArgs } from "node:util";
import { die, ROOT, usage } from "../lib/cli.ts";
import { computeDistTag, isValidSemver } from "./bump.ts";

if (import.meta.main) {
  let parsedArgs: ReturnType<typeof parseArgs>;
  try {
    parsedArgs = parseArgs({
      args: Bun.argv.slice(2),
      options: {
        help: { type: "boolean", short: "h", default: false },
      },
      allowPositionals: true,
      strict: true,
    });
  } catch (err) {
    die(err instanceof Error ? err.message : String(err), 2);
  }
  const { values, positionals } = parsedArgs;

  if (values.help) usage(import.meta.path, 0);

  const tag = positionals[0] ?? process.env.GITHUB_REF_NAME;
  if (!tag) usage(import.meta.path, 2);

  if (!tag.startsWith("v") || !isValidSemver(tag.slice(1))) {
    die(`tag ${tag} is not a valid semver tag (vX.Y.Z)`);
  }

  const version = tag.slice(1);
  const pkgPath = path.join(ROOT, "package.json");
  const parsed: unknown = JSON.parse(await Bun.file(pkgPath).text());
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("version" in parsed) ||
    typeof parsed.version !== "string"
  ) {
    die("package.json is missing a string version field");
  }

  const expectedTag = `v${parsed.version}`;
  if (tag !== expectedTag) {
    die(`tag ${tag} does not match package.json version ${expectedTag}`);
  }

  const distTag = computeDistTag(version);
  const ghOutput = process.env.GITHUB_OUTPUT;
  if (ghOutput) {
    const existing = (await Bun.file(ghOutput).exists())
      ? await Bun.file(ghOutput).text()
      : "";
    const sep = existing.length > 0 && !existing.endsWith("\n") ? "\n" : "";
    await Bun.write(ghOutput, `${existing}${sep}dist_tag=${distTag}\n`);
  }

  process.stdout.write(`dist_tag=${distTag}\n`);
}
