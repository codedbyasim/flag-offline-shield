#!/usr/bin/env node
/**
 * open-shield-pr.mjs
 * Human-in-the-Loop Pull Request workflow for Flag Offline Shield.
 *
 * Defaults to --dry-run so no branch, commit, or GitHub PR is ever created
 * without explicit developer approval (--approve).
 *
 * Actually executes `verify-outage.mjs` and includes its real measured output
 * in the PR body (written with real newlines via `--body-file`, never `|| true`).
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const argv = process.argv.slice(2);
const args = new Set(argv);
const getArg = (flag, fallback) => {
  const idx = argv.indexOf(flag);
  return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : fallback;
};
const isApproved = args.has("--approve");
const mode = isApproved ? "EXECUTE" : "DRY-RUN";
const srcDir = getArg("--src", "./src");

const rootDir = process.cwd();
const branchName = "chore/flag-offline-shield-sync";

function resolveGhBinary() {
  const candidates =
    process.platform === "win32"
      ? ["gh.exe", "C:\\Program Files\\GitHub CLI\\gh.exe"]
      : ["gh"];
  for (const bin of candidates) {
    try {
      execFileSync(bin, ["--version"], { stdio: "ignore" });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

function loadBenchmark() {
  const file = path.join(rootDir, "docs", "token-benchmark.json");
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    return parsed?.status === "measured" ? parsed : null;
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

function runOutageCheck() {
  const scriptPath = path.join(
    rootDir,
    "skills",
    "flag-offline-shield",
    "scripts",
    "verify-outage.mjs"
  );
  const res = spawnSync(
    process.execPath,
    [scriptPath, "--src", srcDir, "--snapshot", "./public/flags.json"],
    { cwd: rootDir, encoding: "utf8" }
  );
  const stdout = (res.stdout ?? "").trim();
  const parsed = stdout ? JSON.parse(stdout) : null;
  return { exitCode: res.status ?? 1, report: parsed, stderr: (res.stderr ?? "").trim() };
}

function buildPrBody(audit, outageResult, benchmark) {
  const tokenLine =
    benchmark?.cliFlagList && benchmark?.skillPromptAndScriptOutputsTotal
      ? `- **Measured CLI Payload:** ${benchmark.cliFlagList.unfilteredBytes} B -> ${benchmark.cliFlagList.filteredBytes} B (${benchmark.cliFlagList.byteReductionPercent}% byte reduction; SKILL.md + 4 script outputs: ${benchmark.skillPromptAndScriptOutputsTotal.totalBytes} B / ~${benchmark.skillPromptAndScriptOutputsTotal.totalEstimatedTokens} est. tokens via bytes/4)`
      : "- **CLI Query:** `flagsmith flag list --json --jq '[.[] | {name: .feature, enabled, value}]'`";

  const outage = outageResult.report;
  const outageLines =
    outageResult.exitCode === 0 && outage?.passed === true
      ? [
          `- **Result:** \`passed: true\` (${outage.flagCount} flags checked in \`${outage.snapshotPath}\`, \`${outage.appCodeScan.unprotectedInits.length}\` unprotected inits in \`${outage.appCodeScan.srcPath}\`)`,
          `- **Positive Control (local mock SDK server):** \`sdkSource: ${outage.positiveControl.sdkSource}\` (${outage.positiveControl.httpRequests} HTTP request)`,
          `- **Unprotected Outage (\`${outage.unprotectedOutage.apiUrl}\`):** \`sdkSource: ${outage.unprotectedOutage.sdkSource}\`, error: \`${outage.unprotectedOutage.networkError}\``,
          `- **Shielded Outage (\`${outage.shieldedOutage.apiUrl}\`):** \`sdkSource: ${outage.shieldedOutage.sdkSource}\`, \`${outage.shieldedOutage.flagsVerified}/${outage.flagCount}\` baked flags verified`,
        ]
      : [
          `- **Result:** \`passed: false\` (exit ${outageResult.exitCode}) — ${outage?.reason || outageResult.stderr || "outage check failed"}`,
        ];

  return (
    [
      "## Flag Offline Shield — Offline Defaults Snapshot Sync",
      "",
      "### Audit Impact Summary (`check-drift.mjs`)",
      `- **Live Flags Scanned:** ${audit.summary.liveFlags}`,
      `- **Drift Items Found:** ${audit.summary.drifted}`,
      `- **Unprotected SDK Inits:** ${audit.summary.unprotectedInits}`,
      `- **Unprotected Call Sites:** ${audit.summary.unprotectedCalls}`,
      tokenLine,
      "",
      "### Outage Verification (`verify-outage.mjs`)",
      ...outageLines,
      "- Human Approval Gate confirmed before branch creation & PR submission",
    ].join("\n") + "\n"
  );
}

function main() {
  const audit = runAudit();
  const outageResult = runOutageCheck();
  const benchmark = loadBenchmark();
  const prTitle = "chore(flags): sync Flagsmith offline defaults snapshot";
  const prBody = buildPrBody(audit, outageResult, benchmark);
  const ghBin = resolveGhBinary();

  console.log(`=== Flag Offline Shield PR Workflow (${mode}) ===`);
  console.log(`Branch:    ${branchName}`);
  console.log(
    `gh CLI:    ${ghBin ? `INSTALLED (${ghBin})` : "NOT INSTALLED (install via winget install --id GitHub.cli)"}`
  );
  console.log(`Title:     ${prTitle}`);
  console.log("\n--- PR Body Preview ---");
  console.log(prBody);
  console.log("-----------------------\n");

  if (!isApproved) {
    console.log("DRY-RUN COMPLETE: No git branch, commit, or GitHub PR was created.");
    console.log("Re-run with `--approve` after human review to execute:");
    console.log("  node scripts/open-shield-pr.mjs --approve");
    process.exit(0);
  }

  if (outageResult.exitCode !== 0 || outageResult.report?.passed !== true) {
    console.error(
      "ERROR: Refusing to open PR because verify-outage.mjs failed on --src. Patch unprotected SDK inits first."
    );
    process.exit(1);
  }

  if (!ghBin) {
    console.error(
      "ERROR: GitHub CLI (`gh`) is required for --approve execution. Run `winget install --id GitHub.cli && gh auth login`."
    );
    process.exit(1);
  }

  const bodyFile = path.join(
    os.tmpdir(),
    `flag-offline-shield-pr-${process.pid}.md`
  );
  fs.writeFileSync(bodyFile, prBody, "utf8");

  try {
    execFileSync("git", ["checkout", "-B", branchName], { stdio: "inherit" });
    execFileSync("git", ["add", "public/flags.json"], { stdio: "inherit" });
    execFileSync("git", ["commit", "-m", prTitle], { stdio: "inherit" });
    execFileSync("git", ["push", "-u", "origin", branchName], { stdio: "inherit" });
    execFileSync(
      ghBin,
      ["pr", "create", "--title", prTitle, "--body-file", bodyFile],
      { stdio: "inherit" }
    );
  } finally {
    fs.rmSync(bodyFile, { force: true });
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
