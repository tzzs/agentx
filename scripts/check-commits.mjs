#!/usr/bin/env node
/**
 * Conventional-commit check for the commits in a range.
 *
 * Release Please derives the next version from the commit subjects, so a
 * subject that is not conventional silently drops a change out of the release
 * notes. That rule used to live as one line in CLAUDE.md; here it is a check
 * that CI runs on every pull request.
 *
 * Usage: node scripts/check-commits.mjs [range]   (default: origin/main...HEAD)
 */

import { execFileSync } from "node:child_process";

const CONVENTIONAL = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]*\))?!?: .+$/i;
/** Merge, revert and release-please commits are not authored by hand as changes. */
const ALLOWED_OTHERS = /^(Merge |Revert |Bump )/;

const range = process.argv[2] ?? "origin/main...HEAD";

function subjects(revisionRange) {
  try {
    return execFileSync("git", ["log", "--no-merges", "--format=%s", revisionRange], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return null;
  }
}

const found = subjects(range);
if (found === null) {
  console.log(`check-commits: "${range}" is not a usable revision range — skipping.`);
  process.exit(0);
}

const offenders = found.filter((subject) => !CONVENTIONAL.test(subject) && !ALLOWED_OTHERS.test(subject));
if (offenders.length > 0) {
  console.error(`check-commits: ${offenders.length} commit(s) in ${range} do not use a conventional subject:`);
  for (const subject of offenders) console.error(`  ${subject}`);
  console.error("\nUse a conventional prefix, e.g. `feat:`, `fix:`, `chore(agents):`, `refactor(server):`.");
  process.exit(1);
}

console.log(`check-commits: ${found.length} commit(s) in ${range} use conventional subjects.`);
