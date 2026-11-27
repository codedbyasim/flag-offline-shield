#!/usr/bin/env node
/**
 * benchmark-tokens.mjs
 * Automated Track 04 Token Efficiency Benchmark for Flag Offline Shield.
 *
 * Compares:
 *   1. Baseline: Unfiltered `flagsmith flag list --json` payload (bytes & estimated LLM tokens)
 *   2. Optimized: `flagsmith flag list --json --jq '[.[] | {name: .feature, enabled, value}]'`
 *
 * Writes output to `docs/token-benchmark.json` (or `--out <path>`).
 * Fails loudly (non-zero exit) on CLI errors, empty stdout, non-JSON, non-array, or 0 flags.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const JQ_EXPR = "[.[] | {name: .feature, enabled, value}]";
const CLI_COMMAND = `flagsmith flag list --json --jq '${JQ_EXPR}'`;

const argv = process.argv.slice(2);
const outFlagIdx = argv.indexOf("--out");
const outPath =
  outFlagIdx !== -1 && argv[outFlagIdx + 1]
    ? path.resolve(process.cwd(), argv[outFlagIdx + 1])
    : path.resolve(process.cwd(), "docs", "token-benchmark.json");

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

function estimateTokens(text) {
  // Heuristic approximation (~4 UTF-8 bytes per token for JSON)
  return Math.max(1, Math.ceil(Buffer.byteLength(text, "utf8") / 4));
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
      `flagsmith ${cliArgs.join(" ")} returned non-JSON output: ${stdout.slice(0, 300)}${
        stderr ? ` | stderr: ${stderr}` : ""
      } (${err.message})`
    );
  }

  if (!Array.isArray(parsed)) {
    throw new Error(
      `flagsmith ${cliArgs.join(" ")} returned non-array JSON (${typeof parsed}): ${stdout.slice(
        0,
        300
      )}`
    );
  }

  return { raw: stdout, parsed };
}

function main() {
  const env = buildEnv();
  const apiUrlArgs = env.FLAGSMITH_API_URL
    ? ["--api-url", env.FLAGSMITH_API_URL]
    : [];

  const unfiltered = runFlagsmithCli(["flag", "list", ...apiUrlArgs, "--json"], env);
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

  const unfilteredBytes = Buffer.byteLength(unfiltered.raw, "utf8");
  const filteredBytes = Buffer.byteLength(filtered.raw, "utf8");
  const unfilteredTokens = estimateTokens(unfiltered.raw);
  const filteredTokens = estimateTokens(filtered.raw);
  const savingsPercent = Number(
    (((unfilteredBytes - filteredBytes) / unfilteredBytes) * 100).toFixed(1)
  );

  const report = {
    status: "verified",
    generatedAt: new Date().toISOString(),
    measurementSource: "live-flagsmith-cli",
    flagCount: unfiltered.parsed.length,
    unfilteredBytes,
    filteredBytes,
    unfilteredTokens,
    filteredTokens,
    savingsPercent,
    cliCommand: CLI_COMMAND,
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
