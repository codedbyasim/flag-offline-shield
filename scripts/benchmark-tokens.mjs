#!/usr/bin/env node
/**
 * benchmark-tokens.mjs
 * Honest Payload & Estimated Token Measurements for Flag Offline Shield.
 *
 * Measures ONLY real CLI, SKILL.md, references/, and bundled script outputs
 * (no synthetic samples, no placeholder numbers). Exits non-zero if there are
 * 0 flags or any CLI/script output is empty or invalid.
 *
 * NOTE: Does NOT claim to measure a "full demo run" (which also includes target
 * app source reads, `git diff`, and interactive chat messages). Reports:
 *   - Unfiltered vs filtered `flagsmith flag list --json`
 *   - `SKILL.md` bytes & bytes/4 estimate
 *   - On-demand `references/*` files
 *   - Every bundled script output (`audit-flags.sh`, `check-drift.mjs`, `bake-snapshot.mjs`, `verify-outage.mjs`)
 *   - `skillPromptAndScriptOutputsTotal` (SKILL.md + 4 script outputs)
 *   - `withAllReferencesTotal` (SKILL.md + all references/* + 4 script outputs)
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SKILL_DIR = path.join(REPO_ROOT, "skills", "flag-offline-shield");
const SKILL_MD_PATH = path.join(SKILL_DIR, "SKILL.md");
const REFERENCES_DIR = path.join(SKILL_DIR, "references");

const JQ_EXPR = "[.[] | {name: .feature, enabled, value}]";
const CLI_COMMAND = `flagsmith flag list --json --jq '${JQ_EXPR}'`;
const TOKEN_ESTIMATION_METHOD =
  "ceil(utf8Bytes / 4) — byte-length heuristic estimate, not an exact model tokenizer count";

const argv = process.argv.slice(2);
const getArg = (flag, fallback) => {
  const idx = argv.indexOf(flag);
  return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : fallback;
};

const outPath = path.resolve(
  process.cwd(),
  getArg("--out", path.join("docs", "token-benchmark.json"))
);
const srcDir = path.resolve(process.cwd(), getArg("--src", "./src"));
const snapshotPath = path.resolve(
  process.cwd(),
  getArg("--snapshot", "./public/flags.json")
);
const outageSrcDir = path.resolve(
  process.cwd(),
  getArg("--outage-src", path.join("fixtures", "patched-app", "src"))
);

function buildEnv() {
  const env = { ...process.env };
  const envFile = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envFile)) {
    const content = fs.readFileSync(envFile, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (key.startsWith("FLAGSMITH_") && !env[key] && val) {
        env[key] = val;
      }
    }
  }
  return env;
}

function measureText(text) {
  const bytes = Buffer.byteLength(text, "utf8");
  const estimatedTokens = bytes === 0 ? 0 : Math.ceil(bytes / 4);
  return { bytes, estimatedTokens };
}

function quoteWinArg(arg) {
  if (/[\s|&<>^"%!]/.test(arg)) {
    return `"${arg.replace(/"/g, '\\"')}"`;
  }
  return arg;
}

function runFlagsmithCli(cliArgs, env) {
  const result =
    process.platform === "win32"
      ? spawnSync(["flagsmith", ...cliArgs.map(quoteWinArg)].join(" "), {
          encoding: "utf8",
          env,
          shell: true,
          timeout: 15000,
        })
      : spawnSync("flagsmith", cliArgs, {
          encoding: "utf8",
          env,
          timeout: 15000,
        });

  if (result.error) {
    throw new Error(`Failed to execute flagsmith CLI: ${result.error.message}`);
  }

  const stdout = (result.stdout ?? "").trim();
  const stderr = (result.stderr ?? "").trim();

  if (result.status !== 0) {
    const details = [stderr, stdout].filter(Boolean).join(" | ");
    throw new Error(
      `flagsmith ${cliArgs.join(" ")} exited with code ${result.status}${
        details ? `: ${details}` : ""
      }`
    );
  }

  if (!stdout) {
    throw new Error(
      `flagsmith ${cliArgs.join(" ")} returned empty stdout.${
        stderr ? ` stderr: ${stderr}` : ""
      }`
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch (err) {
    throw new Error(
      `flagsmith ${cliArgs.join(" ")} returned non-JSON output: ${stdout.slice(
        0,
        300
      )}${stderr ? ` | stderr: ${stderr}` : ""} (${err.message})`
    );
  }

  if (!Array.isArray(parsed)) {
    throw new Error(
      `flagsmith ${cliArgs.join(
        " "
      )} returned non-array JSON (${typeof parsed}): ${stdout.slice(0, 300)}`
    );
  }

  return { raw: stdout, parsed };
}

function runNodeScript(scriptPath, scriptArgs, env, label) {
  const res = spawnSync(process.execPath, [scriptPath, ...scriptArgs], {
    cwd: process.cwd(),
    env,
    encoding: "utf8",
    timeout: 20000,
  });
  if (res.error) {
    throw new Error(`Failed to run ${label}: ${res.error.message}`);
  }
  const stdout = (res.stdout ?? "").trim();
  const stderr = (res.stderr ?? "").trim();
  if (res.status !== 0) {
    throw new Error(
      `${label} exited with code ${res.status}${
        stderr || stdout ? `: ${stderr || stdout}` : ""
      }`
    );
  }
  if (!stdout) {
    throw new Error(`${label} returned empty stdout.`);
  }
  JSON.parse(stdout);
  return stdout;
}

function findBashExecutable() {
  if (process.platform !== "win32") {
    return "/bin/bash";
  }
  const candidates = [
    "C:\\Program Files\\Git\\bin\\bash.exe",
    "C:\\Program Files\\Git\\usr\\bin\\bash.exe",
    "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function runAuditFlagsSh(env) {
  const bashBin = findBashExecutable();
  if (!bashBin) {
    throw new Error(
      "bash executable not found; cannot measure real audit-flags.sh output."
    );
  }
  const scriptPath = path.join(SKILL_DIR, "scripts", "audit-flags.sh");
  const res = spawnSync(bashBin, [scriptPath], {
    cwd: process.cwd(),
    env,
    encoding: "utf8",
    timeout: 20000,
  });
  if (res.error) {
    throw new Error(`Failed to run audit-flags.sh: ${res.error.message}`);
  }
  const stdout = (res.stdout ?? "").trim();
  const stderr = (res.stderr ?? "").trim();
  if (res.status !== 0) {
    throw new Error(
      `audit-flags.sh exited with code ${res.status}${
        stderr || stdout ? `: ${stderr || stdout}` : ""
      }`
    );
  }
  if (!stdout) {
    throw new Error("audit-flags.sh returned empty stdout.");
  }
  const parsed = JSON.parse(stdout);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("audit-flags.sh did not return a non-empty JSON array.");
  }
  return stdout;
}

function measureReferenceDocs() {
  const referenceDocs = {};
  if (!fs.existsSync(REFERENCES_DIR)) return referenceDocs;
  const entries = fs.readdirSync(REFERENCES_DIR).sort();
  for (const name of entries) {
    const full = path.join(REFERENCES_DIR, name);
    if (fs.statSync(full).isFile()) {
      referenceDocs[`references/${name}`] = measureText(
        fs.readFileSync(full, "utf8")
      );
    }
  }
  return referenceDocs;
}

function main() {
  const env = buildEnv();
  const apiUrlArgs = env.FLAGSMITH_API_URL
    ? ["--api-url", env.FLAGSMITH_API_URL]
    : [];

  // 1. Real CLI unfiltered vs filtered `flag list`
  const unfiltered = runFlagsmithCli(
    ["flag", "list", ...apiUrlArgs, "--json"],
    env
  );
  if (unfiltered.parsed.length === 0) {
    throw new Error(
      "flagsmith flag list --json returned 0 flags; cannot benchmark an empty project."
    );
  }

  const filtered = runFlagsmithCli(
    ["flag", "list", ...apiUrlArgs, "--json", "--jq", JQ_EXPR],
    env
  );

  for (let i = 0; i < filtered.parsed.length; i += 1) {
    const item = filtered.parsed[i];
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.name !== "string" ||
      typeof item.enabled !== "boolean"
    ) {
      throw new Error(
        `Filtered CLI output item[${i}] has invalid shape: ${JSON.stringify(item)}`
      );
    }
  }

  const unfilteredMetrics = measureText(unfiltered.raw);
  const filteredMetrics = measureText(filtered.raw);
  const byteReductionPercent = Number(
    (
      ((unfilteredMetrics.bytes - filteredMetrics.bytes) /
        unfilteredMetrics.bytes) *
      100
    ).toFixed(1)
  );

  // 2. Real SKILL.md and on-demand references/*
  const skillMdContent = fs.readFileSync(SKILL_MD_PATH, "utf8");
  const skillDocMetrics = measureText(skillMdContent);
  const referenceDocs = measureReferenceDocs();

  // 3. Every bundled skill script's real output
  const auditShOut = runAuditFlagsSh(env);
  const checkDriftOut = runNodeScript(
    path.join(SKILL_DIR, "scripts", "check-drift.mjs"),
    ["--src", srcDir, "--snapshot", snapshotPath],
    env,
    "check-drift.mjs"
  );

  const tmpBakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "fos-bench-bake-"));
  const tmpBakeSnapshot = path.join(tmpBakeDir, "flags.json");
  let bakeSnapshotOut;
  try {
    bakeSnapshotOut = runNodeScript(
      path.join(SKILL_DIR, "scripts", "bake-snapshot.mjs"),
      ["--out", tmpBakeSnapshot],
      env,
      "bake-snapshot.mjs"
    );
  } finally {
    fs.rmSync(tmpBakeDir, { recursive: true, force: true });
  }

  const verifyOutageOut = runNodeScript(
    path.join(SKILL_DIR, "scripts", "verify-outage.mjs"),
    ["--src", outageSrcDir, "--snapshot", snapshotPath],
    env,
    "verify-outage.mjs"
  );

  const scriptOutputs = {
    "audit-flags.sh": measureText(auditShOut),
    "check-drift.mjs": measureText(checkDriftOut),
    "bake-snapshot.mjs": measureText(bakeSnapshotOut),
    "verify-outage.mjs": measureText(verifyOutageOut),
  };

  // 4. Explicit scoped totals (does NOT claim to include target-repo file reads, git diff, or chat prose)
  const workflowScriptsBytes =
    scriptOutputs["check-drift.mjs"].bytes +
    scriptOutputs["bake-snapshot.mjs"].bytes +
    scriptOutputs["verify-outage.mjs"].bytes;
  const refsTotalBytes = Object.values(referenceDocs).reduce(
    (sum, m) => sum + m.bytes,
    0
  );

  const skillAndScriptsBytes = skillDocMetrics.bytes + workflowScriptsBytes;
  const withAllRefsBytes = skillAndScriptsBytes + refsTotalBytes;

  const report = {
    status: "measured",
    generatedAt: new Date().toISOString(),
    measurementSource: "live-flagsmith-cli",
    tokenEstimationMethod: TOKEN_ESTIMATION_METHOD,
    flagCount: unfiltered.parsed.length,
    cliCommand: CLI_COMMAND,
    cliFlagList: {
      unfilteredBytes: unfilteredMetrics.bytes,
      unfilteredEstimatedTokens: unfilteredMetrics.estimatedTokens,
      filteredBytes: filteredMetrics.bytes,
      filteredEstimatedTokens: filteredMetrics.estimatedTokens,
      byteReductionPercent,
    },
    skillDoc: {
      path: "skills/flag-offline-shield/SKILL.md",
      bytes: skillDocMetrics.bytes,
      estimatedTokens: skillDocMetrics.estimatedTokens,
    },
    referenceDocs,
    scriptOutputs,
    skillPromptAndScriptOutputsTotal: {
      includedComponents: [
        "skills/flag-offline-shield/SKILL.md",
        "scripts/check-drift.mjs",
        "scripts/bake-snapshot.mjs",
        "scripts/verify-outage.mjs",
      ],
      notIncluded: [
        "scripts/audit-flags.sh (optional standalone script; not invoked in default workflow since check-drift.mjs runs the same query)",
        "references/* (loaded on demand only when troubleshooting or checking limitations)",
        "target repository source file reads and git diff output (varies by target repo)",
        "interactive agent/user chat messages",
      ],
      totalBytes: skillAndScriptsBytes,
      totalEstimatedTokens: Math.ceil(skillAndScriptsBytes / 4),
    },
    withAllReferencesTotal: {
      totalBytes: withAllRefsBytes,
      totalEstimatedTokens: Math.ceil(withAllRefsBytes / 4),
    },
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(JSON.stringify(report, null, 2));
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
