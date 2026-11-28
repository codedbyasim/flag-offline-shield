import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT_DIR = process.cwd();
const CHECK_DRIFT = path.join(
  ROOT_DIR,
  "skills",
  "flag-offline-shield",
  "scripts",
  "check-drift.mjs"
);
const VERIFY_OUTAGE = path.join(
  ROOT_DIR,
  "skills",
  "flag-offline-shield",
  "scripts",
  "verify-outage.mjs"
);
const ADVERSARIAL_DIR = path.join(ROOT_DIR, "fixtures", "adversarial");

interface ScriptResult<T = Record<string, unknown>> {
  status: number | null;
  stdout: string;
  stderr: string;
  json: T | null;
}

function parseJsonSafe<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function runDrift<T = Record<string, unknown>>(
  caseName: string,
  extraArgs: string[] = []
): ScriptResult<T> {
  const caseDir = path.join(ADVERSARIAL_DIR, caseName);
  const res = spawnSync(
    process.execPath,
    [
      CHECK_DRIFT,
      "--src",
      path.join(caseDir, "src"),
      "--snapshot",
      path.join(caseDir, "public", "flags.json"),
      "--live-file",
      path.join(caseDir, "live.json"),
      ...extraArgs,
    ],
    { cwd: ROOT_DIR, encoding: "utf8" }
  );
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    json: parseJsonSafe<T>(res.stdout ?? ""),
  };
}

function runVerify<T = Record<string, unknown>>(
  caseName: string,
  extraArgs: string[] = []
): ScriptResult<T> {
  const caseDir = path.join(ADVERSARIAL_DIR, caseName);
  const res = spawnSync(
    process.execPath,
    [
      VERIFY_OUTAGE,
      "--src",
      path.join(caseDir, "src"),
      "--snapshot",
      path.join(caseDir, "public", "flags.json"),
      ...extraArgs,
    ],
    { cwd: ROOT_DIR, encoding: "utf8" }
  );
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    json: parseJsonSafe<T>(res.stdout ?? ""),
  };
}

interface DriftJson {
  summary: {
    totalInits: number;
    unprotectedInits: number;
    totalCalls: number;
    unprotectedCalls: number;
  };
  unprotectedInits: Array<{
    init: string;
    reason: string;
    reasons?: string[];
  }>;
  unprotectedCalls: Array<{
    call: string;
    flagName: string | null;
    reason: string;
  }>;
  uncoveredFlags?: Array<{ name: string }>;
  unknownFlags?: Array<{ name: string }>;
  unverified?: Array<{ kind: string; reason: string }>;
}

interface VerifyJson {
  passed: boolean;
  sdkAndStaticCheck?: "passed" | "failed";
  appRuntime?: "passed" | "failed" | "not_run";
  reason?: string;
  smoke?: { command: string; exitCode: number; error?: string };
  appCodeScan: {
    totalInits: number;
    unprotectedInits: Array<{ init: string; reason: string; reasons?: string[] }>;
    unprotectedCalls?: Array<{ call: string; flagName: string | null }>;
    uncoveredFlags?: Array<{ name: string }>;
    unverified?: Array<{ kind: string; reason: string }>;
  };
}

describe("Adversarial scanner and verifier cases", () => {
  it("Case A (empty defaults): fails empty const object passed as defaultFlags", () => {
    const drift = runDrift<DriftJson>("case-a-empty-defaults");
    expect(drift.status).toBe(0);
    expect(drift.json?.unprotectedInits).toHaveLength(1);
    expect(drift.json?.unprotectedInits[0].reasons).toContain("empty_defaults");
    expect(drift.json?.unprotectedInits[0].reason).toMatch(/empty_defaults/i);

    const verify = runVerify<VerifyJson>("case-a-empty-defaults");
    expect(verify.status).not.toBe(0);
    expect(verify.json?.passed).toBe(false);
    expect(verify.json?.appCodeScan.unprotectedInits).toHaveLength(1);
  });

  it("Case B (wrong defaults): reports uncovered promo flag when defaults only cover unrelated flag", () => {
    const drift = runDrift<DriftJson>("case-b-wrong-defaults");
    expect(drift.status).toBe(0);
    expect(drift.json?.uncoveredFlags?.map((f) => f.name)).toContain("promo");

    const verify = runVerify<VerifyJson>("case-b-wrong-defaults");
    expect(verify.status).not.toBe(0);
    expect(verify.json?.passed).toBe(false);
    expect(
      verify.json?.appCodeScan.uncoveredFlags?.map((f) => f.name)
    ).toContain("promo");
  });

  it("Case C (app crashes): flags unprotected getValue() cast as string.toUpperCase()", () => {
    const drift = runDrift<DriftJson>("case-c-app-crashes");
    expect(drift.status).toBe(0);
    expect(drift.json?.unprotectedCalls).toHaveLength(1);
    expect(drift.json?.unprotectedCalls[0].flagName).toBe("promo");

    const verify = runVerify<VerifyJson>("case-c-app-crashes");
    expect(verify.status).not.toBe(0);
    expect(verify.json?.passed).toBe(false);
    expect(verify.json?.appCodeScan.unprotectedCalls).toHaveLength(1);
  });

  it("Case D (ghost flag): reports flag absent from live Flagsmith under unknownFlags", () => {
    const drift = runDrift<DriftJson>("case-d-ghost-flag");
    expect(drift.status).toBe(0);
    expect(drift.json?.unknownFlags?.map((f) => f.name)).toContain(
      "this_flag_does_not_exist_anywhere"
    );
  });

  it("Case H (class field): detects class field createFlagsmithInstance() and this.client init/call", () => {
    const drift = runDrift<DriftJson>("case-h-class-field");
    expect(drift.status).toBe(0);
    expect(drift.json?.summary.totalInits).toBe(1);
    expect(drift.json?.summary.unprotectedInits).toBe(1);
    expect(drift.json?.summary.unprotectedCalls).toBe(1);
    expect(drift.json?.unprotectedInits[0].init).toContain("this.client.init()");

    const verify = runVerify<VerifyJson>("case-h-class-field");
    expect(verify.status).not.toBe(0);
    expect(verify.json?.passed).toBe(false);
  });

  it("Case H2 (masked): unprotected class field in one file is not masked by protected init in another", () => {
    const drift = runDrift<DriftJson>("case-h2-masked");
    expect(drift.status).toBe(0);
    expect(drift.json?.summary.totalInits).toBe(2);
    expect(drift.json?.summary.unprotectedInits).toBe(1);
    expect(drift.json?.summary.unprotectedCalls).toBe(1);

    const verify = runVerify<VerifyJson>("case-h2-masked");
    expect(verify.status).not.toBe(0);
    expect(verify.json?.passed).toBe(false);
  });

  it("Case I (fire and forget): flags init() without await or .catch() as missing_rejection_handler", () => {
    const drift = runDrift<DriftJson>("case-i-fire-and-forget");
    expect(drift.status).toBe(0);
    expect(drift.json?.summary.totalInits).toBe(1);
    expect(drift.json?.summary.unprotectedInits).toBe(1);
    expect(drift.json?.unprotectedInits[0].reasons).toContain(
      "missing_rejection_handler"
    );
    expect(drift.json?.unprotectedInits[0].reasons).not.toContain(
      "missing_defaults"
    );
    expect(drift.json?.unprotectedInits[0].reason).toMatch(
      /missing_rejection_handler/i
    );

    const verify = runVerify<VerifyJson>("case-i-fire-and-forget");
    expect(verify.status).not.toBe(0);
    expect(verify.json?.passed).toBe(false);
    expect(verify.json?.reason ?? "").not.toMatch(/lacking offline defaults/i);
  });

  it("Case F (next-line fallback): does not flag getValue() when every use of v is guarded", () => {
    const drift = runDrift<DriftJson>("case-f-next-line-fallback");
    expect(drift.status).toBe(0);
    expect(drift.json?.summary.unprotectedInits).toBe(0);
    expect(drift.json?.summary.unprotectedCalls).toBe(0);
    expect(drift.json?.uncoveredFlags ?? []).toHaveLength(0);

    const verify = runVerify<VerifyJson>("case-f-next-line-fallback");
    expect(verify.status).toBe(0);
    expect(verify.json?.passed).toBe(true);
  });

  it("Case G (spread config): resolves defaultFlags spread from same-file const base object", () => {
    const drift = runDrift<DriftJson>("case-g-spread-config");
    expect(drift.status).toBe(0);
    expect(drift.json?.summary.totalInits).toBe(1);
    expect(drift.json?.summary.unprotectedInits).toBe(0);
    expect(drift.json?.summary.unprotectedCalls).toBe(0);

    const verify = runVerify<VerifyJson>("case-g-spread-config");
    expect(verify.status).toBe(0);
    expect(verify.json?.passed).toBe(true);
  });
});

describe("Scanner Phase 2 edge cases and --fail-on-findings", () => {
  function runTempDrift(
    files: Record<string, string>,
    snapshotFlags: Record<string, { id?: number; enabled: boolean; value: unknown }>,
    liveFlags: Array<{ name: string; enabled: boolean; value: unknown }>,
    extraArgs: string[] = []
  ): ScriptResult<DriftJson> {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fos-p2-"));
    try {
      const srcDir = path.join(tmpDir, "src");
      fs.mkdirSync(srcDir, { recursive: true });
      for (const [rel, content] of Object.entries(files)) {
        const full = path.join(srcDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
      }
      const snapPath = path.join(tmpDir, "flags.json");
      fs.writeFileSync(snapPath, JSON.stringify({ flags: snapshotFlags }), "utf8");
      const livePath = path.join(tmpDir, "live.json");
      fs.writeFileSync(livePath, JSON.stringify(liveFlags), "utf8");

      const res = spawnSync(
        process.execPath,
        [
          CHECK_DRIFT,
          "--src",
          srcDir,
          "--snapshot",
          snapPath,
          "--live-file",
          livePath,
          ...extraArgs,
        ],
        { cwd: ROOT_DIR, encoding: "utf8" }
      );
      return {
        status: res.status,
        stdout: res.stdout ?? "",
        stderr: res.stderr ?? "",
        json: parseJsonSafe<DriftJson>(res.stdout ?? ""),
      };
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  it("flags Case F partial guard when one use of v is guarded and another use is unguarded", () => {
    const res = runTempDrift(
      {
        "app.ts": `import flagsmith from "flagsmith/isomorphic";
const defaultFlags = { promo: { id: 1, enabled: true, value: "SAVE10" } };
export async function boot(environmentID: string) {
  try { await flagsmith.init({ environmentID, defaultFlags }); } catch {}
  const v = flagsmith.getValue("promo");
  const safe = v ?? "fallback";
  const crash = (v as string).toUpperCase();
  return { safe, crash };
}
`,
      },
      { promo: { id: 1, enabled: true, value: "SAVE10" } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(res.status).toBe(0);
    expect(res.json?.summary.unprotectedCalls).toBe(1);
    expect(res.json?.unprotectedCalls[0].flagName).toBe("promo");
  });

  it("reports opaque config and untracked instance placement under unverified", () => {
    const res = runTempDrift(
      {
        "app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
declare const externalConfig: { environmentID: string };
export async function boot() {
  const client = createFlagsmithInstance();
  try { await client.init(externalConfig); } catch {}
  const box = { nested: createFlagsmithInstance() };
  return box;
}
`,
      },
      { promo: { id: 1, enabled: true, value: "SAVE10" } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(res.status).toBe(0);
    expect(res.json?.unverified?.map((u) => u.kind)).toContain("unverified_defaults");
    expect(res.json?.unverified?.map((u) => u.kind)).toContain("untracked_instance");
  });

  it("--fail-on-findings exits 2 on findings, 0 when clean, and 1 on tool errors", () => {
    const dirty = runDrift("case-a-empty-defaults", ["--fail-on-findings"]);
    expect(dirty.status).toBe(2);

    const clean = runDrift("case-f-next-line-fallback", ["--fail-on-findings"]);
    expect(clean.status).toBe(0);

    const missingSrc = spawnSync(
      process.execPath,
      [
        CHECK_DRIFT,
        "--src",
        path.join(ADVERSARIAL_DIR, "does-not-exist-xyz"),
        "--snapshot",
        path.join(ADVERSARIAL_DIR, "case-f-next-line-fallback", "public", "flags.json"),
        "--live-file",
        path.join(ADVERSARIAL_DIR, "case-f-next-line-fallback", "live.json"),
        "--fail-on-findings",
      ],
      { cwd: ROOT_DIR, encoding: "utf8" }
    );
    expect(missingSrc.status).toBe(1);
  });

  it("collects Node SDK (flagsmith-nodejs) getEnvironmentFlags() literal flag reads", () => {
    const res = runTempDrift(
      {
        "server.ts": `import Flagsmith from "flagsmith-nodejs";
const client = new Flagsmith({
  environmentKey: "ser.key",
  defaultFlagHandler: () => ({ enabled: false, value: null }),
});
export async function check() {
  const flags = await client.getEnvironmentFlags();
  const enabled = flags.isFeatureEnabled("node_bool_flag");
  const val = flags.getFeatureValue("node_val_flag");
  return { enabled, val };
}
`,
      },
      { node_bool_flag: { enabled: false, value: null } },
      [{ name: "node_bool_flag", enabled: false, value: null }]
    );
    expect(res.status).toBe(0);
    expect(res.json?.summary.totalCalls).toBe(2);
    expect(res.json?.summary.unprotectedCalls).toBe(1);
    expect(res.json?.unprotectedCalls[0].flagName).toBe("node_val_flag");
    expect(res.json?.uncoveredFlags?.map((f) => f.name)).toEqual(["node_val_flag"]);
    expect(res.json?.unknownFlags?.map((f) => f.name)).toEqual(["node_val_flag"]);
  });
});

describe("verify-outage.mjs Phase 3 honesty and --smoke reporting", () => {
  it("reports sdkAndStaticCheck='passed' and appRuntime='not_run' when --smoke is omitted", () => {
    const verify = runVerify<VerifyJson>("case-f-next-line-fallback");
    expect(verify.status).toBe(0);
    expect(verify.json?.passed).toBe(true);
    expect(verify.json?.sdkAndStaticCheck).toBe("passed");
    expect(verify.json?.appRuntime).toBe("not_run");
  });

  it("sets FLAGSMITH_OUTAGE_URL and reports appRuntime='passed' when --smoke succeeds", () => {
    const smokeScript =
      'node -e "if(process.env.FLAGSMITH_OUTAGE_URL!==\'http://127.0.0.1:59999/api/v1/\')process.exit(2)"';
    const verify = runVerify<VerifyJson>("case-g-spread-config", [
      "--smoke",
      smokeScript,
    ]);
    expect(verify.status).toBe(0);
    expect(verify.json?.passed).toBe(true);
    expect(verify.json?.sdkAndStaticCheck).toBe("passed");
    expect(verify.json?.appRuntime).toBe("passed");
    expect(verify.json?.smoke?.exitCode).toBe(0);
  });

  it("reports passed=false, sdkAndStaticCheck='passed', appRuntime='failed' when --smoke fails", () => {
    const verify = runVerify<VerifyJson>("case-f-next-line-fallback", [
      "--smoke",
      'node -e "process.exit(1)"',
    ]);
    expect(verify.status).not.toBe(0);
    expect(verify.json?.passed).toBe(false);
    expect(verify.json?.sdkAndStaticCheck).toBe("passed");
    expect(verify.json?.appRuntime).toBe("failed");
    expect(verify.json?.smoke?.exitCode).toBe(1);
  });

  it("fails verification when unverified items are detected", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fos-p3-unverified-"));
    try {
      const srcDir = path.join(tmpDir, "src");
      fs.mkdirSync(srcDir, { recursive: true });
      fs.writeFileSync(
        path.join(srcDir, "app.ts"),
        `import { createFlagsmithInstance } from "flagsmith/isomorphic";
declare const externalConfig: { environmentID: string };
export async function boot() {
  const client = createFlagsmithInstance();
  try { await client.init(externalConfig); } catch {}
  return client;
}
`,
        "utf8"
      );
      const snapPath = path.join(tmpDir, "flags.json");
      fs.writeFileSync(
        snapPath,
        JSON.stringify({ flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } }),
        "utf8"
      );

      const res = spawnSync(
        process.execPath,
        [VERIFY_OUTAGE, "--src", srcDir, "--snapshot", snapPath],
        { cwd: ROOT_DIR, encoding: "utf8" }
      );
      const json = parseJsonSafe<VerifyJson>(res.stdout ?? "");
      expect(res.status).not.toBe(0);
      expect(json?.passed).toBe(false);
      expect(json?.sdkAndStaticCheck).toBe("failed");
      expect(json?.appRuntime).toBe("not_run");
      expect(json?.appCodeScan.unverified?.length).toBeGreaterThan(0);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("Phase 5.5 defaultFlags resolution and extra scanner/verifier tests", () => {
  function runTempCase(
    files: Record<string, string>,
    snapshotObj: { flags: Record<string, { id?: number; enabled: boolean; value: unknown }> },
    liveFlags: Array<{ name: string; enabled: boolean; value: unknown }>,
    smokeCmd?: string
  ) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fos-p55-"));
    try {
      const srcDir = path.join(tmpDir, "src");
      fs.mkdirSync(srcDir, { recursive: true });
      for (const [rel, content] of Object.entries(files)) {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, content, "utf8");
      }
      const snapPath = path.join(tmpDir, "public", "flags.json");
      fs.mkdirSync(path.dirname(snapPath), { recursive: true });
      fs.writeFileSync(snapPath, JSON.stringify(snapshotObj), "utf8");

      const livePath = path.join(tmpDir, "live.json");
      fs.writeFileSync(livePath, JSON.stringify(liveFlags), "utf8");

      const driftRes = spawnSync(
        process.execPath,
        [CHECK_DRIFT, "--src", srcDir, "--snapshot", snapPath, "--live-file", livePath],
        { cwd: ROOT_DIR, encoding: "utf8" }
      );
      const verifyArgs = [VERIFY_OUTAGE, "--src", srcDir, "--snapshot", snapPath];
      if (smokeCmd) verifyArgs.push("--smoke", smokeCmd);
      const verifyRes = spawnSync(process.execPath, verifyArgs, {
        cwd: ROOT_DIR,
        encoding: "utf8",
      });

      return {
        drift: {
          status: driftRes.status,
          json: parseJsonSafe<DriftJson>(driftRes.stdout ?? ""),
        },
        verify: {
          status: verifyRes.status,
          json: parseJsonSafe<VerifyJson>(verifyRes.stdout ?? ""),
        },
      };
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  it("2a) imported snapshot JSON (snapshot.flags) is verified and coverage-checked", () => {
    const okCase = runTempCase(
      {
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: snapshot.flags }); } catch {}
  return client.getValue("promo") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(okCase.drift.json?.unverified).toEqual([]);
    expect(okCase.drift.json?.uncoveredFlags).toEqual([]);
    expect(okCase.verify.status).toBe(0);
    expect(okCase.verify.json?.passed).toBe(true);

    const uncoveredCase = runTempCase(
      {
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: snapshot.flags }); } catch {}
  return client.getValue("missing_from_json") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [
        { name: "promo", enabled: true, value: "SAVE10" },
        { name: "missing_from_json", enabled: true, value: "X" },
      ]
    );
    expect(uncoveredCase.drift.json?.uncoveredFlags?.map((f) => f.name)).toEqual([
      "missing_from_json",
    ]);
    expect(uncoveredCase.verify.status).not.toBe(0);
    expect(uncoveredCase.verify.json?.passed).toBe(false);

    const emptyJsonCase = runTempCase(
      {
        "src/empty.json": `{"flags":{}}`,
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import emptySnap from "./empty.json";
export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: emptySnap.flags }); } catch {}
  return client.getValue("promo") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(emptyJsonCase.drift.json?.unprotectedInits[0]?.reasons).toContain(
      "empty_defaults"
    );
    expect(emptyJsonCase.verify.status).not.toBe(0);
    expect(emptyJsonCase.verify.json?.passed).toBe(false);
  });

  it("2b) traceable helper building defaults from snapshot is verified, opaque helper is unverified", () => {
    const traceableLoop = runTempCase(
      {
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
function buildDefaults(flagsMap: Record<string, { enabled: boolean; value: unknown }>) {
  const out: Record<string, { id: number; enabled: boolean; value: unknown }> = {};
  let idx = 1;
  for (const [k, v] of Object.entries(flagsMap)) {
    out[k] = { id: idx++, enabled: v.enabled, value: v.value };
  }
  return out;
}
export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: buildDefaults(snapshot.flags) }); } catch {}
  return client.getValue("promo") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(traceableLoop.drift.json?.unverified).toEqual([]);
    expect(traceableLoop.drift.json?.uncoveredFlags).toEqual([]);
    expect(traceableLoop.verify.status).toBe(0);
    expect(traceableLoop.verify.json?.passed).toBe(true);

    const traceableFromEntries = runTempCase(
      {
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
const makeDefaults = () => Object.fromEntries(Object.entries(snapshot.flags));
export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: makeDefaults() }); } catch {}
  return client.getValue("promo") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(traceableFromEntries.drift.json?.unverified).toEqual([]);
    expect(traceableFromEntries.verify.status).toBe(0);
    expect(traceableFromEntries.verify.json?.passed).toBe(true);

    const opaqueHelper = runTempCase(
      {
        "src/helper.ts": `export function getRemoteDefaults() { return {}; }`,
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import { getRemoteDefaults } from "./helper";
export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: getRemoteDefaults() }); } catch {}
  return client.getValue("promo") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(opaqueHelper.drift.json?.unverified?.map((u) => u.kind)).toContain(
      "unverified_defaults"
    );
    expect(opaqueHelper.verify.status).not.toBe(0);
    expect(opaqueHelper.verify.json?.passed).toBe(false);
  });

  it("2c) function parameter with no resolvable source is unverified and verify-outage fails", () => {
    const paramCase = runTempCase(
      {
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import type { IFlags } from "flagsmith/types";
export async function boot(environmentID: string, defaultFlags: IFlags) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags }); } catch {}
  return client.getValue("promo") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(paramCase.drift.json?.unverified?.map((u) => u.kind)).toContain(
      "unverified_defaults"
    );
    expect(paramCase.verify.status).not.toBe(0);
    expect(paramCase.verify.json?.passed).toBe(false);
    expect(paramCase.verify.json?.appCodeScan.unverified?.length).toBeGreaterThan(0);
  });

  it("2d) empty object imported from another file fails as empty_defaults", () => {
    const crossEmpty = runTempCase(
      {
        "src/empty.ts": `export const EMPTY = {};`,
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import { EMPTY } from "./empty";
export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: EMPTY }); } catch {}
  return client.getValue("promo") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(crossEmpty.drift.json?.unprotectedInits[0]?.reasons).toContain(
      "empty_defaults"
    );
    expect(crossEmpty.verify.status).not.toBe(0);
    expect(crossEmpty.verify.json?.passed).toBe(false);
  });

  it("3a) const v = getValue(..) used once with ?? and once unguarded is flagged", () => {
    const mixedOrder1 = runTempCase(
      {
        "src/app.ts": `import flagsmith from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
export async function boot(environmentID: string) {
  try { await flagsmith.init({ environmentID, defaultFlags: snapshot.flags }); } catch {}
  const v = flagsmith.getValue("promo");
  const safe = v ?? "d";
  const raw = v;
  return { safe, raw };
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(mixedOrder1.drift.json?.summary.unprotectedCalls).toBe(1);
    expect(mixedOrder1.verify.status).not.toBe(0);
    expect(mixedOrder1.verify.json?.passed).toBe(false);
  });

  it("3b) non-Flagsmith cart.getValue('currency') is excluded from uncoveredFlags and unknownFlags", () => {
    const nonFs = runTempCase(
      {
        "src/app.ts": `import flagsmith from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
const cart = { getValue: (k: string) => k };
export async function boot(environmentID: string) {
  try { await flagsmith.init({ environmentID, defaultFlags: snapshot.flags }); } catch {}
  const currency = cart.getValue("currency");
  const promo = flagsmith.getValue("promo") ?? "";
  return { currency, promo };
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(nonFs.drift.json?.uncoveredFlags).toEqual([]);
    expect(nonFs.drift.json?.unknownFlags).toEqual([]);
    expect(nonFs.drift.json?.summary.unprotectedCalls).toBe(0);
    expect(nonFs.verify.status).toBe(0);
    expect(nonFs.verify.json?.passed).toBe(true);
  });

  it("3c) this.client assigned inside a class constructor is detected", () => {
    const ctorClient = runTempCase(
      {
        "src/service.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
export class S {
  private client: ReturnType<typeof createFlagsmithInstance>;
  constructor() {
    this.client = createFlagsmithInstance();
  }
  async boot(environmentID: string) {
    await this.client.init({ environmentID });
    return this.client.getValue("promo");
  }
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(ctorClient.drift.json?.summary.totalInits).toBe(1);
    expect(ctorClient.drift.json?.summary.unprotectedInits).toBe(1);
    expect(ctorClient.drift.json?.summary.unprotectedCalls).toBe(1);
    expect(ctorClient.verify.status).not.toBe(0);
    expect(ctorClient.verify.json?.passed).toBe(false);
  });

  it("4) verify-outage report includes the exact smoke command that ran", () => {
    const smokeCmd = 'node -e "process.exit(0)"';
    const okSmoke = runTempCase(
      {
        "src/app.ts": `import flagsmith from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
export async function boot(environmentID: string) {
  try { await flagsmith.init({ environmentID, defaultFlags: snapshot.flags }); } catch {}
  return flagsmith.getValue("promo") ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }],
      smokeCmd
    );
    expect(okSmoke.verify.status).toBe(0);
    expect(okSmoke.verify.json?.appRuntime).toBe("passed");
    expect(okSmoke.verify.json?.smoke?.command).toBe(smokeCmd);
  });

  it("dynamic non-literal flag keys in getValue(k) and hasFeature(k) are reported under unverified and fail verify-outage", () => {
    const dynGetValue = runTempCase(
      {
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
export async function boot(environmentID: string, k: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: snapshot.flags }); } catch {}
  return client.getValue(k) ?? "";
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(dynGetValue.drift.json?.unverified?.map((u) => u.kind)).toContain(
      "dynamic_flag_key"
    );
    expect(dynGetValue.verify.status).not.toBe(0);
    expect(dynGetValue.verify.json?.passed).toBe(false);
    expect(dynGetValue.verify.json?.sdkAndStaticCheck).toBe("failed");

    const dynHasFeature = runTempCase(
      {
        "src/app.ts": `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import snapshot from "../public/flags.json";
export async function boot(environmentID: string, k: string) {
  const client = createFlagsmithInstance();
  try { await client.init({ environmentID, defaultFlags: snapshot.flags }); } catch {}
  return client.hasFeature(k);
}
`,
      },
      { flags: { promo: { id: 1, enabled: true, value: "SAVE10" } } },
      [{ name: "promo", enabled: true, value: "SAVE10" }]
    );
    expect(dynHasFeature.drift.json?.unverified?.map((u) => u.kind)).toContain(
      "dynamic_flag_key"
    );
    expect(dynHasFeature.verify.status).not.toBe(0);
    expect(dynHasFeature.verify.json?.passed).toBe(false);
    expect(dynHasFeature.verify.json?.sdkAndStaticCheck).toBe("failed");
  });
});
