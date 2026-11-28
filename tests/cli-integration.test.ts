import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  runFlagsmithEvalJs,
  writeSnapshotAtomically,
} from "@/lib/flagsmith-cli";

const ROOT_DIR = process.cwd();
const CHECK_DRIFT_SCRIPT = path.join(
  ROOT_DIR,
  "skills",
  "flag-offline-shield",
  "scripts",
  "check-drift.mjs"
);
const AUDIT_FLAGS_SH = path.join(
  ROOT_DIR,
  "skills",
  "flag-offline-shield",
  "scripts",
  "audit-flags.sh"
);
const BENCHMARK_SCRIPT = path.join(ROOT_DIR, "scripts", "benchmark-tokens.mjs");

const EXPECTED_JQ = "[.[] | {name: .feature, enabled, value}]";

/**
 * Fake `flagsmith` CLI implementation in Node.js mimicking real @flagsmith/cli v2.0.0:
 * - Returns real `flag list --json` item shape:
 *     {"feature":"name","type":"standard","description":"...","enabled":true,"value":...}
 * - Applies the real `[.[] | {name: .feature, enabled, value}]` projection, and mimics
 *   real CLI error ("expected an object but got: string" with exit 0) if `.feature.name`
 *   or `.feature_state_value` is ever passed.
 * - Supports FAKE_CLI_MODE to reproduce CLI v2.0.0 wrapper exit-0 failures.
 */
const FAKE_CLI_JS = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const mode = process.env.FAKE_CLI_MODE || "ok";
const argsLogFile = process.env.FAKE_CLI_ARGS_LOG;

if (argsLogFile) {
  fs.appendFileSync(argsLogFile, JSON.stringify(args) + "\\n", "utf8");
}

const realFlagList = [
  {
    feature: "checkout_promo_banner",
    type: "standard",
    description: "Checkout promo banner code",
    enabled: true,
    value: "FLASH20",
    segment_overrides: 0,
    identity_overrides: 0,
    code_references: 0,
    lifecycle_stage: "new",
  },
  {
    feature: "promo_discount_pct",
    type: "standard",
    description: "Checkout discount percentage",
    enabled: true,
    value: 20,
    segment_overrides: 0,
    identity_overrides: 0,
    code_references: 0,
    lifecycle_stage: "new",
  },
  {
    feature: "ai_checkout_assistant",
    type: "standard",
    description: "Enable AI checkout assistant",
    enabled: true,
    value: null,
    segment_overrides: 0,
    identity_overrides: 0,
    code_references: 0,
    lifecycle_stage: "new",
  },
];

// Simulate @flagsmith/cli v2.0.0 npm wrapper returning exit code 0 even on failure
if (mode === "empty-exit-0") {
  process.stderr.write("Error: not logged in\\nRun flagsmith login\\n");
  process.exit(0);
}
if (mode === "error-stdout-exit-0") {
  process.stdout.write("Error: not logged in\\nRun \`flagsmith login\`, or set FLAGSMITH_API_KEY for non-interactive use.\\n");
  process.exit(0);
}
if (mode === "non-array-exit-0") {
  process.stdout.write(JSON.stringify({ error: "unauthorized", detail: "Invalid API key" }) + "\\n");
  process.exit(0);
}
if (mode === "empty-array-exit-0") {
  process.stdout.write("[]\\n");
  process.exit(0);
}
if (mode === "invalid-eval-shape-exit-0") {
  process.stdout.write(JSON.stringify({ error: "not found" }) + "\\n");
  process.exit(0);
}

if (args[0] === "flag" && args[1] === "list") {
  const apiUrlIdx = args.indexOf("--api-url");
  if (apiUrlIdx !== -1 && args[apiUrlIdx + 1]?.includes("/api/v1")) {
    process.stderr.write("Error: GET " + args[apiUrlIdx + 1] + "/api/v1/environments/ returned 404 Not Found\\n");
    process.exit(0);
  }

  const jqIdx = args.indexOf("--jq");
  if (jqIdx !== -1) {
    const expr = args[jqIdx + 1] || "";
    if (expr.includes(".feature.name") || expr.includes(".feature_state_value")) {
      process.stderr.write("Error: jq: expected an object but got: string\\n");
      process.exit(0);
    }
    if (expr !== ${JSON.stringify(EXPECTED_JQ)}) {
      process.stderr.write("Error: unexpected jq filter: " + expr + "\\n");
      process.exit(0);
    }
    const projected = realFlagList.map((item) => ({
      name: item.feature,
      enabled: item.enabled,
      value: item.value,
    }));
    process.stdout.write(JSON.stringify(projected) + "\\n");
    process.exit(0);
  }

  process.stdout.write(JSON.stringify(realFlagList, null, 2) + "\\n");
  process.exit(0);
}

if ((args[0] === "eval" || args[0] === "evaluate") && args.includes("--js")) {
  if (args.includes("--api-url")) {
    process.stderr.write("Error: eval should use --sdk-api-url, not --api-url\\n");
    process.exit(0);
  }
  const sdkUrlIdx = args.indexOf("--sdk-api-url");
  const sdkBase =
    sdkUrlIdx !== -1 && args[sdkUrlIdx + 1]
      ? args[sdkUrlIdx + 1].replace(/\\/+$/, "")
      : "https://edge.api.flagsmith.com";

  if (sdkBase.includes("/api/v1")) {
    process.stderr.write("Error: --sdk-api-url must not include /api/v1/\\n");
    process.exit(0);
  }

  const payload = {
    api: sdkBase + "/api/v1/",
    flags: Object.fromEntries(
      realFlagList.map((item) => [
        item.feature,
        { enabled: item.enabled, value: item.value },
      ])
    ),
  };
  process.stdout.write(JSON.stringify(payload, null, 2) + "\\n");
  process.exit(0);
}

process.stderr.write("Error: unsupported fake flagsmith args: " + args.join(" ") + "\\n");
process.exit(0);
`;

function findBashExecutable(): string | null {
  if (process.platform !== "win32") {
    return "/bin/bash";
  }
  const candidates = [
    "C:\\Program Files\\Git\\bin\\bash.exe",
    "C:\\Program Files\\Git\\usr\\bin\\bash.exe",
    "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

describe("Flagsmith CLI integration & exit-0 failure handling", () => {
  let tmpDir: string;
  let fakeBinDir: string;
  let snapshotFile: string;
  let srcFixtureDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "flag-offline-shield-cli-"));
    fakeBinDir = path.join(tmpDir, "bin");
    srcFixtureDir = path.join(tmpDir, "src");
    fs.mkdirSync(fakeBinDir, { recursive: true });
    fs.mkdirSync(srcFixtureDir, { recursive: true });
    fs.writeFileSync(
      path.join(srcFixtureDir, "client.ts"),
      `import { createFlagsmithInstance } from "flagsmith/isomorphic";
export async function initClient() {
  const fsClient = createFlagsmithInstance();
  try {
    await fsClient.init({
      environmentID: "test",
      api: "https://edge.api.flagsmith.com/api/v1/",
      defaultFlags: { checkout_promo_banner: { id: 1, enabled: true, value: "FLASH20" } },
    });
  } catch {
    // defaultFlags remain active
  }
  return fsClient;
}
`,
      "utf8"
    );

    const fakeScriptPath = path.join(fakeBinDir, "fake-flagsmith.cjs");
    fs.writeFileSync(fakeScriptPath, FAKE_CLI_JS, "utf8");

    // Windows wrapper (.cmd)
    const cmdWrapper = `@echo off\r\n"${process.execPath}" "${fakeScriptPath}" %*\r\n`;
    fs.writeFileSync(path.join(fakeBinDir, "flagsmith.cmd"), cmdWrapper, "utf8");

    // POSIX / Git Bash wrapper
    const posixScriptPath = fakeScriptPath.split(path.sep).join("/");
    const posixNodePath = process.execPath.split(path.sep).join("/");
    const shWrapper = `#!/usr/bin/env bash\n"${posixNodePath}" "${posixScriptPath}" "$@"\n`;
    const shPath = path.join(fakeBinDir, "flagsmith");
    fs.writeFileSync(shPath, shWrapper, { encoding: "utf8", mode: 0o755 });

    snapshotFile = path.join(tmpDir, "flags.json");
    fs.writeFileSync(
      snapshotFile,
      JSON.stringify(
        {
          api: "https://edge.api.flagsmith.com/api/v1/",
          flags: {
            checkout_promo_banner: { enabled: true, value: "OLD10" },
            promo_discount_pct: { enabled: true, value: 20 },
          },
        },
        null,
        2
      ),
      "utf8"
    );
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function envWithFakeCli(extra: Record<string, string | undefined> = {}) {
    const pathKey =
      Object.keys(process.env).find((k) => k.toLowerCase() === "path") ??
      "PATH";
    const existingPath = process.env[pathKey] ?? "";
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      [pathKey]: `${fakeBinDir}${path.delimiter}${existingPath}`,
      FLAGSMITH_API_KEY: "test-fake-key",
    };
    delete env.FLAGSMITH_API_URL;
    delete env.FLAGSMITH_SDK_API_URL;
    for (const [k, v] of Object.entries(extra)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
    return env;
  }

  it("check-drift.mjs parses real CLI shape using [.[] | {name: .feature, enabled, value}] and forwards --api-url without /api/v1/", () => {
    const argsLog = path.join(tmpDir, "check-drift-args.log");
    const res = spawnSync(
      process.execPath,
      [CHECK_DRIFT_SCRIPT, "--src", srcFixtureDir, "--snapshot", snapshotFile],
      {
        cwd: tmpDir,
        encoding: "utf8",
        env: envWithFakeCli({
          FLAGSMITH_API_URL: "http://127.0.0.1:8000",
          FAKE_CLI_ARGS_LOG: argsLog,
        }),
      }
    );

    expect(res.status).toBe(0);
    const report = JSON.parse(res.stdout);
    expect(report.source).toBe("cli");
    expect(report.summary.liveFlags).toBe(3);
    expect(report.summary.inSync).toBe(1);
    expect(report.summary.drifted).toBe(2);

    const byName = Object.fromEntries(
      report.drift.map((f: { name: string; status: string }) => [
        f.name,
        f.status,
      ])
    );
    expect(byName).toEqual({
      checkout_promo_banner: "DRIFTED",
      ai_checkout_assistant: "MISSING_IN_SNAPSHOT",
    });

    const recordedArgs = JSON.parse(
      fs.readFileSync(argsLog, "utf8").trim().split(/\r?\n/)[0]
    ) as string[];
    expect(recordedArgs).toContain("--api-url");
    expect(recordedArgs).toContain("http://127.0.0.1:8000");
    expect(recordedArgs).toContain("--jq");
    expect(recordedArgs).toContain(EXPECTED_JQ);
  });

  it.each([
    ["empty-exit-0", /empty stdout/i],
    ["error-stdout-exit-0", /non-JSON output/i],
    ["non-array-exit-0", /non-array JSON/i],
  ])(
    "check-drift.mjs exits non-zero when fake CLI fails with exit code 0 (%s)",
    (mode, expectedErrorPattern) => {
      const res = spawnSync(
        process.execPath,
        [CHECK_DRIFT_SCRIPT, "--src", srcFixtureDir, "--snapshot", snapshotFile],
        {
          cwd: tmpDir,
          encoding: "utf8",
          env: envWithFakeCli({ FAKE_CLI_MODE: mode }),
        }
      );

      expect(res.status).not.toBe(0);
      expect(res.stderr).toMatch(expectedErrorPattern);
    }
  );

  it("benchmark-tokens.mjs measures real CLI payload, SKILL.md, all script outputs, and fails non-zero on exit-0 CLI errors", () => {
    const outFile = path.join(tmpDir, "bench-out.json");
    const okRes = spawnSync(
      process.execPath,
      [
        BENCHMARK_SCRIPT,
        "--out",
        outFile,
        "--src",
        srcFixtureDir,
        "--outage-src",
        srcFixtureDir,
        "--snapshot",
        snapshotFile,
      ],
      {
        cwd: tmpDir,
        encoding: "utf8",
        env: envWithFakeCli(),
      }
    );

    expect(okRes.status).toBe(0);
    const bench = JSON.parse(fs.readFileSync(outFile, "utf8"));
    expect(bench.status).toBe("measured");
    expect(bench.measurementSource).toBe("live-flagsmith-cli");
    expect(bench.tokenEstimationMethod).toMatch(/bytes\s*\/\s*4|utf8Bytes \/ 4/i);
    expect(bench.flagCount).toBe(3);
    expect(bench.cliFlagList.unfilteredBytes).toBeGreaterThan(
      bench.cliFlagList.filteredBytes
    );
    expect(bench.skillDoc.bytes).toBeGreaterThan(0);
    expect(bench.skillDoc.bytes).toBeLessThan(6000);
    expect(Object.keys(bench.referenceDocs).length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(bench.scriptOutputs)).toEqual([
      "audit-flags.sh",
      "check-drift.mjs",
      "bake-snapshot.mjs",
      "verify-outage.mjs",
    ]);
    expect(bench.skillPromptAndScriptOutputsTotal.totalBytes).toBe(
      bench.skillDoc.bytes +
        bench.scriptOutputs["audit-flags.sh"].bytes +
        bench.scriptOutputs["check-drift.mjs"].bytes +
        bench.scriptOutputs["bake-snapshot.mjs"].bytes +
        bench.scriptOutputs["verify-outage.mjs"].bytes
    );
    expect(bench.withAllReferencesTotal.totalBytes).toBeGreaterThan(
      bench.skillPromptAndScriptOutputsTotal.totalBytes
    );
    expect(bench.cliCommand).toContain(EXPECTED_JQ);

    for (const failMode of [
      "empty-exit-0",
      "error-stdout-exit-0",
      "non-array-exit-0",
      "empty-array-exit-0",
    ]) {
      const failRes = spawnSync(
        process.execPath,
        [
          BENCHMARK_SCRIPT,
          "--out",
          path.join(tmpDir, `bench-${failMode}.json`),
          "--src",
          srcFixtureDir,
          "--snapshot",
          snapshotFile,
        ],
        {
          cwd: tmpDir,
          encoding: "utf8",
          env: envWithFakeCli({ FAKE_CLI_MODE: failMode }),
        }
      );
      expect(failRes.status).not.toBe(0);
      expect(failRes.stderr.trim().length).toBeGreaterThan(0);
    }
  });

  it("runFlagsmithEvalJs uses --sdk-api-url (not --api-url) and never overwrites snapshot on exit-0 failure", () => {
    const argsLog = path.join(tmpDir, "eval-args.log");
    const targetSnapshot = path.join(tmpDir, "protected-flags.json");
    const initialContent = JSON.stringify(
      { api: "https://edge.api.flagsmith.com/api/v1/", flags: { keep_me: { enabled: true, value: "SAFE" } } },
      null,
      2
    );
    fs.writeFileSync(targetSnapshot, initialContent, "utf8");

    // 1. Success path with FLAGSMITH_SDK_API_URL (and FLAGSMITH_API_URL set to prove --api-url is NOT passed to eval)
    const snapshot = runFlagsmithEvalJs({
      cwd: tmpDir,
      env: envWithFakeCli({
        FLAGSMITH_API_URL: "http://127.0.0.1:8000",
        FLAGSMITH_SDK_API_URL: "http://127.0.0.1:8001",
        FAKE_CLI_ARGS_LOG: argsLog,
      }),
    });

    expect(snapshot.api).toBe("http://127.0.0.1:8001/api/v1/");
    expect(snapshot.flags.checkout_promo_banner).toEqual({
      enabled: true,
      value: "FLASH20",
    });

    const recordedArgs = JSON.parse(
      fs.readFileSync(argsLog, "utf8").trim().split(/\r?\n/)[0]
    ) as string[];
    expect(recordedArgs).toContain("--sdk-api-url");
    expect(recordedArgs).toContain("http://127.0.0.1:8001");
    expect(recordedArgs).not.toContain("--api-url");

    // 2. Failure paths with exit code 0 MUST throw and leave targetSnapshot untouched
    for (const failMode of [
      "empty-exit-0",
      "error-stdout-exit-0",
      "invalid-eval-shape-exit-0",
    ]) {
      expect(() => {
        const result = runFlagsmithEvalJs({
          cwd: tmpDir,
          env: envWithFakeCli({ FAKE_CLI_MODE: failMode }),
        });
        writeSnapshotAtomically(targetSnapshot, result);
      }).toThrow();

      expect(fs.readFileSync(targetSnapshot, "utf8")).toBe(initialContent);
    }
  });

  const bashPath = findBashExecutable();
  it.skipIf(!bashPath)(
    "audit-flags.sh returns projected flags and exits non-zero on exit-0 CLI failures",
    () => {
      const env = envWithFakeCli();
      const okRes = spawnSync(bashPath!, [AUDIT_FLAGS_SH], {
        cwd: tmpDir,
        encoding: "utf8",
        env,
      });

      expect(okRes.status).toBe(0);
      const parsed = JSON.parse(okRes.stdout);
      expect(parsed).toEqual([
        { name: "checkout_promo_banner", enabled: true, value: "FLASH20" },
        { name: "promo_discount_pct", enabled: true, value: 20 },
        { name: "ai_checkout_assistant", enabled: true, value: null },
      ]);

      for (const failMode of [
        "empty-exit-0",
        "error-stdout-exit-0",
        "non-array-exit-0",
      ]) {
        const failRes = spawnSync(bashPath!, [AUDIT_FLAGS_SH], {
          cwd: tmpDir,
          encoding: "utf8",
          env: envWithFakeCli({ FAKE_CLI_MODE: failMode }),
        });
        expect(failRes.status).not.toBe(0);
        expect(failRes.stderr.trim().length).toBeGreaterThan(0);
      }
    }
  );
});
