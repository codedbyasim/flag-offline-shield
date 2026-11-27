#!/usr/bin/env node
/**
 * check-drift.mjs
 * Low-token Flagsmith offline snapshot drift detector + unprotected SDK call & init scanner.
 * Outputs compact JSON designed for Agent Skill consumption and Control Room API routes.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const srcDir = getArg("--src", "./src");
const snapshotPath = getArg("--snapshot", "./public/flags.json");
const liveFilePath = getArg("--live-file", null);
const jqExpr = "[.[] | {name: .feature, enabled, value}]";

/**
 * Loads FLAGSMITH_* keys from .env.local into a copy of process.env if unset.
 */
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

function quoteWinArg(arg) {
  if (/[\s|&<>^"%!]/.test(arg)) {
    return `"${arg.replace(/"/g, '\\"')}"`;
  }
  return arg;
}

function runFlagsmith(cliArgs, env) {
  if (process.platform === "win32") {
    const cmdLine = ["flagsmith", ...cliArgs.map(quoteWinArg)].join(" ");
    return spawnSync(cmdLine, {
      encoding: "utf8",
      env,
      shell: true,
      timeout: 15000,
    });
  }
  return spawnSync("flagsmith", cliArgs, {
    encoding: "utf8",
    env,
    timeout: 15000,
  });
}

function parseValidatedFlagArray(rawStdout, stderrText, sourceLabel) {
  const trimmed = (rawStdout ?? "").trim();
  const stderr = (stderrText ?? "").trim();

  if (!trimmed) {
    throw new Error(
      `${sourceLabel} returned empty stdout.${stderr ? ` stderr: ${stderr}` : ""}`
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    throw new Error(
      `${sourceLabel} returned non-JSON output: ${trimmed.slice(0, 300)}${
        stderr ? ` | stderr: ${stderr}` : ""
      } (${err.message})`
    );
  }

  if (!Array.isArray(parsed)) {
    throw new Error(
      `${sourceLabel} returned non-array JSON (${typeof parsed}): ${trimmed.slice(0, 300)}`
    );
  }

  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i];
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      typeof item.name !== "string" ||
      typeof item.enabled !== "boolean"
    ) {
      throw new Error(
        `${sourceLabel} item[${i}] has invalid shape (expected {name: string, enabled: boolean, value}): ${JSON.stringify(
          item
        )}`
      );
    }
  }

  return parsed;
}

function loadLiveFlags() {
  if (liveFilePath) {
    let raw;
    try {
      raw = fs.readFileSync(liveFilePath, "utf8");
    } catch (err) {
      throw new Error(`Failed to read live fixture ${liveFilePath}: ${err.message}`);
    }
    const flags = parseValidatedFlagArray(raw, "", `Live fixture (${liveFilePath})`);
    return { source: "fixture", flags };
  }

  const env = buildEnv();
  const cliArgs = ["flag", "list"];
  if (env.FLAGSMITH_API_URL) {
    cliArgs.push("--api-url", env.FLAGSMITH_API_URL);
  }
  cliArgs.push("--json", "--jq", jqExpr);

  const result = runFlagsmith(cliArgs, env);
  if (result.error) {
    throw new Error(`Failed to execute flagsmith CLI: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const details = [result.stderr, result.stdout]
      .map((s) => (s ?? "").trim())
      .filter(Boolean)
      .join(" | ");
    throw new Error(
      `flagsmith flag list exited with code ${result.status}${details ? `: ${details}` : ""}`
    );
  }

  // @flagsmith/cli v2.0.0 npm wrapper may exit 0 even when the native binary fails.
  // Always validate stdout is non-empty JSON array of {name, enabled, value}.
  const flags = parseValidatedFlagArray(
    result.stdout,
    result.stderr,
    "flagsmith flag list"
  );
  return { source: "cli", flags };
}

function loadSnapshot(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function normalizeValue(val) {
  return val === undefined ? null : val;
}

function toPosixRelative(filePath) {
  return path.relative(process.cwd(), filePath).split(path.sep).join("/");
}

function scanCodebase(dir) {
  if (!fs.existsSync(dir)) return { callSites: [], sdkInits: [] };

  const callSites = [];
  const sdkInits = [];
  const callPattern = /(hasFeature|getValue|useFlags|isFeatureEnabled)\s*\(([^)]*)\)/g;
  const initPattern = /(flagsmith\.init\s*\(|<FlagsmithProvider\b|new\s+Flagsmith\s*\()/g;

  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === ".next" || entry.name.startsWith(".")) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
        const content = fs.readFileSync(fullPath, "utf8");
        const lines = content.split(/\r?\n/);
        const relFile = toPosixRelative(fullPath);

        lines.forEach((line, i) => {
          // 1. Scan SDK flag-reading call sites
          callPattern.lastIndex = 0;
          let match;
          while ((match = callPattern.exec(line)) !== null) {
            const rawArgs = match[2] || "";
            const flagMatch = rawArgs.match(/["'`]([^"'`]+)["'`]/);
            const hasInlineFallback = /\?\?|\|\||default/i.test(line) || /,\s*[^)\s]+/.test(rawArgs);
            callSites.push({
              file: relFile,
              line: i + 1,
              call: match[1],
              flagName: flagMatch ? flagMatch[1] : null,
              hasInlineFallback,
            });
          }

          // 2. Scan SDK initializations for offline fallback config
          initPattern.lastIndex = 0;
          let initMatch;
          while ((initMatch = initPattern.exec(line)) !== null) {
            const windowText = lines.slice(i, Math.min(i + 15, lines.length)).join("\n");
            const hasOfflineDefaults =
              /\b(defaultFlags|serverState|defaultFlagHandler|default_flag_handler|cacheFlags)\b/.test(
                windowText
              );
            sdkInits.push({
              file: relFile,
              line: i + 1,
              init: initMatch[1].trim(),
              hasOfflineDefaults,
            });
          }
        });
      }
    }
  };

  walk(dir);
  return { callSites, sdkInits };
}

function computeDrift(liveFlags, snapshot) {
  const snapFlags = snapshot?.flags && typeof snapshot.flags === "object" ? snapshot.flags : snapshot || {};
  const liveMap = new Map(liveFlags.map((f) => [f.name, f]));
  const allFlagStatuses = [];

  for (const item of liveFlags) {
    const local = snapFlags[item.name];
    const liveVal = normalizeValue(item.value);
    if (!local) {
      allFlagStatuses.push({
        name: item.name,
        status: "MISSING_IN_SNAPSHOT",
        live: { enabled: Boolean(item.enabled), value: liveVal },
        local: null,
      });
    } else {
      const localVal = normalizeValue(local.value);
      const isDrifted = Boolean(local.enabled) !== Boolean(item.enabled) || localVal !== liveVal;
      allFlagStatuses.push({
        name: item.name,
        status: isDrifted ? "DRIFTED" : "IN_SYNC",
        live: { enabled: Boolean(item.enabled), value: liveVal },
        local: { enabled: Boolean(local.enabled), value: localVal },
      });
    }
  }

  // Detect flags present in local snapshot that no longer exist in live Flagsmith
  for (const [name, local] of Object.entries(snapFlags)) {
    if (!liveMap.has(name) && local && typeof local === "object" && "enabled" in local) {
      allFlagStatuses.push({
        name,
        status: "STALE_IN_SNAPSHOT",
        live: null,
        local: { enabled: Boolean(local.enabled), value: normalizeValue(local.value) },
      });
    }
  }

  return allFlagStatuses;
}

let liveResult;
try {
  liveResult = loadLiveFlags();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const snapshot = loadSnapshot(snapshotPath);
const { callSites, sdkInits } = scanCodebase(srcDir);

const flags = computeDrift(liveResult.flags, snapshot);
const drift = flags.filter((f) => f.status !== "IN_SYNC");

const summary = {
  source: liveResult.source,
  snapshotPath: toPosixRelative(path.resolve(snapshotPath)),
  snapshotExists: Boolean(snapshot),
  liveCount: liveResult.flags.length,
  inSyncCount: flags.filter((f) => f.status === "IN_SYNC").length,
  driftCount: drift.length,
  unprotectedCalls: callSites.filter((c) => !c.hasInlineFallback).length,
  unprotectedInits: sdkInits.filter((s) => !s.hasOfflineDefaults).length,
  flags,
  drift,
  sdkInits,
  callSites,
};

console.log(JSON.stringify(summary, null, 2));
