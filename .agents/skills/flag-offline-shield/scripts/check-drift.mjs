#!/usr/bin/env node
/**
 * check-drift.mjs
 * Low-token Flagsmith offline snapshot drift detector + unprotected SDK call & init scanner.
 * Outputs compact JSON designed for Agent Skill consumption and Control Room API routes.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync, execSync } from "node:child_process";

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
};

const srcDir = getArg("--src", "./src");
const snapshotPath = getArg("--snapshot", "./public/flags.json");
const liveFilePath = getArg("--live-file", null);
const jqExpr = "[.[] | {name: .feature.name, enabled: .enabled, value: .feature_state_value}]";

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

function loadLiveFlags() {
  if (liveFilePath) {
    try {
      const parsed = JSON.parse(fs.readFileSync(liveFilePath, "utf8"));
      return { source: "fixture", flags: Array.isArray(parsed) ? parsed : [] };
    } catch (err) {
      return { source: "fixture", error: `Failed to read live fixture ${liveFilePath}: ${err.message}` };
    }
  }

  const env = buildEnv();
  const apiUrlArgs = env.FLAGSMITH_API_URL ? ["--api-url", env.FLAGSMITH_API_URL] : [];

  try {
    let raw;
    if (process.platform === "win32") {
      const apiFlag = env.FLAGSMITH_API_URL ? ` --api-url "${env.FLAGSMITH_API_URL}"` : "";
      raw = execSync(`flagsmith flag list${apiFlag} --json --jq "${jqExpr}"`, {
        encoding: "utf8",
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } else {
      raw = execFileSync("flagsmith", ["flag", "list", ...apiUrlArgs, "--json", "--jq", jqExpr], {
        encoding: "utf8",
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
    }
    const parsed = JSON.parse(raw.trim() || "[]");
    return { source: "cli", flags: Array.isArray(parsed) ? parsed : [] };
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr).trim() : err.message;
    return {
      source: "cli",
      error: `Could not query live Flagsmith CLI. Ensure \`flagsmith init\` and FLAGSMITH_API_KEY are configured. (${stderr})`,
    };
  }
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

const liveResult = loadLiveFlags();
const snapshot = loadSnapshot(snapshotPath);
const { callSites, sdkInits } = scanCodebase(srcDir);

const flags = Array.isArray(liveResult.flags) ? computeDrift(liveResult.flags, snapshot) : [];
const drift = flags.filter((f) => f.status !== "IN_SYNC");

const summary = {
  source: liveResult.source,
  snapshotPath: toPosixRelative(path.resolve(snapshotPath)),
  snapshotExists: Boolean(snapshot),
  liveCount: Array.isArray(liveResult.flags) ? liveResult.flags.length : 0,
  inSyncCount: flags.filter((f) => f.status === "IN_SYNC").length,
  driftCount: drift.length,
  unprotectedCalls: callSites.filter((c) => !c.hasInlineFallback).length,
  unprotectedInits: sdkInits.filter((s) => !s.hasOfflineDefaults).length,
  flags,
  drift,
  sdkInits,
  callSites,
  ...(liveResult.error ? { cliError: liveResult.error } : {}),
};

console.log(JSON.stringify(summary, null, 2));
