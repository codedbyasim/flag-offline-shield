#!/usr/bin/env node
/**
 * open-shield-pr.mjs
 * Human-in-the-Loop Pull Request workflow for Flag Offline Shield.
 *
 * Defaults to --dry-run so no branch, commit, or GitHub PR is ever created
 * without explicit developer approval (--approve).
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const args = new Set(process.argv.slice(2));
const isApproved = args.has("--approve");
const mode = isApproved ? "EXECUTE" : "DRY-RUN";

const rootDir = process.cwd();
const branchName = "chore/flag-offline-shield-sync";

function loadBenchmark() {
  const file = path.join(rootDir, "docs", "token-benchmark.json");
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function runAudit() {
  const scriptPath = path.join(
    rootDir,
    "skills",
    "flag-offline-shield",
    "scripts",
    "check-drift.mjs"
  );
  const raw = execFileSync(
    process.execPath,
    [scriptPath, "--src", "./src", "--snapshot", "./public/flags.json"],
    { cwd: rootDir, encoding: "utf8" }
  );
  return JSON.parse(raw);
}

function hasGhCli() {
  try {
    execFileSync(process.platform === "win32" ? "gh.exe" : "gh", ["--version"], {
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function buildPrBody(audit, benchmark) {
  const tokenLine =
    benchmark?.cliFlagList && benchmark?.fullDemoRunTotal
      ? `- **Measured CLI Payload:** ${benchmark.cliFlagList.unfilteredBytes} B -> ${benchmark.cliFlagList.filteredBytes} B (${benchmark.cliFlagList.byteReductionPercent}% byte reduction; full demo run: ${benchmark.fullDemoRunTotal.totalBytes} B / ~${benchmark.fullDemoRunTotal.totalEstimatedTokens} est. tokens via bytes/4)`
      : "- **CLI Query:** `flagsmith flag list --json --jq '[.[] | {name: .feature, enabled, value}]'`";

  return [
    "## Flag Offline Shield — Offline Defaults Sync & Fallback Hardening",
    "",
    "### Audit Impact Summary",
    `- **Live Flags Scanned:** ${audit.summary.liveFlags}`,
    `- **Drift Items Found:** ${audit.summary.drifted}`,
    `- **Unprotected SDK Inits:** ${audit.summary.unprotectedInits}`,
    `- **Unprotected Call Sites:** ${audit.summary.unprotectedCalls}`,
    tokenLine,
    "",
    "### Verification",
    "- `npm test` — Outage resilience test suite (local mock SDK control + unreachable `http://127.0.0.1:1/api/v1/`)",
    "- Human Approval Gate confirmed before branch creation & PR submission",
  ].join("\n");
}

function main() {
  const audit = runAudit();
  const benchmark = loadBenchmark();
  const prTitle =
    "chore(flags): sync offline defaults & harden Flagsmith fallbacks";
  const prBody = buildPrBody(audit, benchmark);
  const ghAvailable = hasGhCli();

  console.log(`=== Flag Offline Shield PR Workflow (${mode}) ===`);
  console.log(`Branch:    ${branchName}`);
  console.log(`gh CLI:    ${ghAvailable ? "INSTALLED" : "NOT INSTALLED (install via winget install --id GitHub.cli)"}`);
  console.log(`Title:     ${prTitle}`);
  console.log("\n--- PR Body Preview ---");
  console.log(prBody);
  console.log("-----------------------\n");

  if (!isApproved) {
    console.log("DRY-RUN COMPLETE: No git branch, commit, or GitHub PR was created.");
    console.log("Re-run with `--approve` after human review to execute:");
    console.log(`  node scripts/open-shield-pr.mjs --approve`);
    process.exit(0);
  }

  if (!ghAvailable) {
    console.error(
      "ERROR: GitHub CLI (`gh`) is required for --approve execution. Run `winget install --id GitHub.cli && gh auth login`."
    );
    process.exit(1);
  }

  execFileSync("git", ["checkout", "-B", branchName], { stdio: "inherit" });
  execFileSync("git", ["add", "public/flags.json"], { stdio: "inherit" });
  execFileSync("git", ["commit", "-m", prTitle], { stdio: "inherit" });
  execFileSync("git", ["push", "-u", "origin", branchName], { stdio: "inherit" });
  execFileSync("gh", ["pr", "create", "--title", prTitle, "--body", prBody], {
    stdio: "inherit",
  });
}

main();
