import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { IFlags } from "flagsmith/types";
import type { AuditReport, OfflineSnapshot } from "@/lib/types";
import { initPatchedClient } from "../fixtures/patched-app/src/client";

const ROOT_DIR = process.cwd();
const CHECK_DRIFT = path.join(
  ROOT_DIR,
  "skills",
  "flag-offline-shield",
  "scripts",
  "check-drift.mjs"
);
const FIXTURE_LIVE = path.join(
  ROOT_DIR,
  "fixtures",
  "sample-app",
  "live-flags.fixture.json"
);
const FIXTURE_SNAPSHOT = path.join(
  ROOT_DIR,
  "fixtures",
  "sample-app",
  "public",
  "flags.json"
);

function runScannerOn(srcPath: string): AuditReport {
  const stdout = execFileSync(
    process.execPath,
    [
      CHECK_DRIFT,
      "--src",
      srcPath,
      "--snapshot",
      FIXTURE_SNAPSHOT,
      "--live-file",
      FIXTURE_LIVE,
    ],
    { cwd: ROOT_DIR, encoding: "utf8" }
  );
  return JSON.parse(stdout) as AuditReport;
}

describe("TypeScript AST Drift & Fallback Scanner (check-drift.mjs)", () => {
  it("outputs compact schema (summary + only problem rows, no duplicated arrays)", () => {
    const report = runScannerOn(path.join(ROOT_DIR, "fixtures", "sample-app", "src"));

    // Assert compact schema: no duplicated full-list arrays
    const rawKeys = Object.keys(report as unknown as Record<string, unknown>);
    expect(rawKeys).not.toContain("flags");
    expect(rawKeys).not.toContain("sdkInits");
    expect(rawKeys).not.toContain("callSites");

    expect(report.source).toBe("fixture");
    expect(report.snapshotExists).toBe(true);
    expect(report.summary).toEqual({
      liveFlags: 3,
      inSync: 1,
      drifted: 3,
      scannedFiles: 1,
      totalInits: 1,
      unprotectedInits: 1,
      totalCalls: 3,
      unprotectedCalls: 1,
      uncoveredFlags: 1,
      unknownFlags: 1,
      unverified: 0,
    });

    // Only non-IN_SYNC rows appear in drift (dark_mode_v2 is IN_SYNC so excluded)
    const driftByName = Object.fromEntries(
      report.drift.map((d) => [d.name, d.status])
    );
    expect(driftByName).toEqual({
      checkout_promo_banner: "DRIFTED",
      ai_checkout_assistant: "MISSING_IN_SNAPSHOT",
      legacy_banner: "STALE_IN_SNAPSHOT",
    });
  });

  it("fixture 1: detects unprotected init on createFlagsmithInstance() and ignores protected init", () => {
    const report = runScannerOn(
      path.join(ROOT_DIR, "fixtures", "scanner-cases", "create-instance-init.ts")
    );

    expect(report.summary.totalInits).toBe(2);
    expect(report.summary.unprotectedInits).toBe(1);
    expect(report.unprotectedInits).toHaveLength(1);
    expect(report.unprotectedInits[0]).toMatchObject({
      file: "fixtures/scanner-cases/create-instance-init.ts",
      init: "client.init()",
    });
  });

  it("fixture 2: detects multi-line init() and multi-line getValue() calls accurately", () => {
    const report = runScannerOn(
      path.join(ROOT_DIR, "fixtures", "scanner-cases", "multiline-calls.ts")
    );

    expect(report.summary.totalInits).toBe(1);
    expect(report.summary.unprotectedInits).toBe(1);
    expect(report.unprotectedInits[0].init).toBe("flagsmith.init()");

    expect(report.summary.totalCalls).toBe(2);
    expect(report.summary.unprotectedCalls).toBe(1);
    expect(report.unprotectedCalls).toHaveLength(1);
    expect(report.unprotectedCalls[0]).toMatchObject({
      call: "getValue",
      flagName: "checkout_promo_banner",
    });
  });

  it("fixture 3: detects unprotected <FlagsmithProvider> props and allows serverState / options.defaultFlags", () => {
    const report = runScannerOn(
      path.join(ROOT_DIR, "fixtures", "scanner-cases", "flagsmith-provider.tsx")
    );

    expect(report.summary.totalInits).toBe(3);
    expect(report.summary.unprotectedInits).toBe(1);
    expect(report.unprotectedInits).toHaveLength(1);
    expect(report.unprotectedInits[0]).toMatchObject({
      file: "fixtures/scanner-cases/flagsmith-provider.tsx",
      init: "<FlagsmithProvider>",
    });
  });

  it("fixture 4: only counts calls on Flagsmith objects/imports, ignoring unrelated .getValue()/.hasFeature()", () => {
    const report = runScannerOn(
      path.join(
        ROOT_DIR,
        "fixtures",
        "scanner-cases",
        "non-flagsmith-getvalue.ts"
      )
    );

    expect(report.summary.totalCalls).toBe(1);
    expect(report.summary.unprotectedCalls).toBe(1);
    expect(report.unprotectedCalls).toHaveLength(1);
    expect(report.unprotectedCalls[0]).toMatchObject({
      call: "getValue",
      flagName: "checkout_promo_banner",
    });
  });

  it("fixture 5: does NOT treat { json: true }, { skipAnalytics: true }, bare 2nd args, or 'default' var names as fallbacks", () => {
    const report = runScannerOn(
      path.join(
        ROOT_DIR,
        "fixtures",
        "scanner-cases",
        "second-arg-not-fallback.ts"
      )
    );

    expect(report.summary.totalCalls).toBe(7);
    expect(report.summary.unprotectedCalls).toBe(4);
    expect(report.unprotectedCalls.map((c) => c.flagName)).toEqual([
      "json_config",
      "promo_banner",
      "discount_pct",
      "named_default_var",
    ]);
  });

  it("fixture 6: does NOT report boolean hasFeature() in if, &&, !, standalone, or { fallback: true }", () => {
    const report = runScannerOn(
      path.join(
        ROOT_DIR,
        "fixtures",
        "scanner-cases",
        "has-feature-boolean.ts"
      )
    );

    expect(report.summary.totalCalls).toBe(5);
    expect(report.summary.unprotectedCalls).toBe(0);
    expect(report.unprotectedCalls).toEqual([]);
  });

  it("fixture 7: handles useFlags() destructuring, object access, and traits 2nd arg correctly", () => {
    const report = runScannerOn(
      path.join(ROOT_DIR, "fixtures", "scanner-cases", "use-flags-hook.tsx")
    );

    expect(report.summary.totalCalls).toBe(4);
    expect(report.summary.unprotectedCalls).toBe(2);
    expect(report.unprotectedCalls.map((c) => c.flagName)).toEqual([
      "checkout_promo_banner",
      "ai_checkout_assistant",
    ]);
    expect(report.unprotectedCalls.every((c) => c.call === "useFlags")).toBe(
      true
    );
  });

  it("detects this repo's own unprotected createFlagsmithInstance().init() in src/lib/flagsmith-clients.ts", () => {
    const report = runScannerOn(path.join(ROOT_DIR, "src"));

    expect(report.summary.totalInits).toBe(2);
    expect(report.summary.unprotectedInits).toBe(1);
    expect(report.unprotectedInits).toHaveLength(1);
    expect(report.unprotectedInits[0]).toMatchObject({
      file: "src/lib/flagsmith-clients.ts",
      init: "instance.init()",
    });

    // Cross-file typed SdkEvalResult.instance calls in SplitComparisonHero.tsx:
    // 2 hasFeature (boolean, not flagged) + 2 protected getValue + 2 unprotected getValue
    expect(report.summary.totalCalls).toBe(6);
    expect(report.summary.unprotectedCalls).toBe(2);
    expect(
      report.unprotectedCalls.every(
        (c) =>
          c.file === "src/components/SplitComparisonHero.tsx" &&
          c.call === "getValue"
      )
    ).toBe(true);
  });

  it("exits non-zero when --src does not exist or scans 0 JS/TS files", () => {
    const missingRes = spawnSync(
      process.execPath,
      [
        CHECK_DRIFT,
        "--src",
        path.join(ROOT_DIR, "nonexistent-src-dir-xyz"),
        "--snapshot",
        FIXTURE_SNAPSHOT,
        "--live-file",
        FIXTURE_LIVE,
      ],
      { cwd: ROOT_DIR, encoding: "utf8" }
    );
    expect(missingRes.status).not.toBe(0);
    expect(missingRes.stderr).toMatch(/does not exist/i);

    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "fos-empty-src-"));
    try {
      fs.writeFileSync(path.join(emptyDir, "README.md"), "no code here\n", "utf8");
      const emptyRes = spawnSync(
        process.execPath,
        [
          CHECK_DRIFT,
          "--src",
          emptyDir,
          "--snapshot",
          FIXTURE_SNAPSHOT,
          "--live-file",
          FIXTURE_LIVE,
        ],
        { cwd: ROOT_DIR, encoding: "utf8" }
      );
      expect(emptyRes.status).not.toBe(0);
      expect(emptyRes.stderr).toMatch(/scanned 0/i);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it("fixture 8: reports awaited/returned init() with defaultFlags lacking non-rethrowing try/catch or .catch()", () => {
    const report = runScannerOn(
      path.join(
        ROOT_DIR,
        "fixtures",
        "scanner-cases",
        "init-rejection-handling.ts"
      )
    );

    expect(report.summary.totalInits).toBe(8);
    expect(report.summary.unprotectedInits).toBe(5);
    expect(report.unprotectedInits).toHaveLength(5);

    const lines = report.unprotectedInits.map((i) => i.line);
    // Lines 10 (awaited without handling), 18 (try/finally), 29 (rethrowing catch),
    // 39 (returned without catch), 46 (returned inside sync try/catch)
    expect(lines).toEqual([10, 18, 29, 39, 46]);
    expect(
      report.unprotectedInits.every((i) => /try\/catch|\.catch\(\)/i.test(i.reason))
    ).toBe(true);
  });

  it("patched fixture (fixtures/patched-app/src/client.ts) passes scanner AND resolves with default values against http://127.0.0.1:59999/api/v1/", async () => {
    const patchedFile = path.join(
      ROOT_DIR,
      "fixtures",
      "patched-app",
      "src",
      "client.ts"
    );
    const report = runScannerOn(patchedFile);
    expect(report.summary.totalInits).toBe(1);
    expect(report.summary.unprotectedInits).toBe(0);

    const liveSnapshot = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "public", "flags.json"), "utf8")
    ) as OfflineSnapshot;
    const defaultFlags: IFlags = {};
    for (const [k, v] of Object.entries(liveSnapshot.flags)) {
      defaultFlags[k] = {
        id: v.id ?? 0,
        enabled: Boolean(v.enabled),
        value: v.value,
      };
    }

    // Must resolve (NOT reject) against dead endpoint and serve baked defaults
    const client = await initPatchedClient(
      "outage-test-env",
      defaultFlags,
      "http://127.0.0.1:59999/api/v1/"
    );

    expect(client.loadingState?.source).toBe("DEFAULT_FLAGS");
    expect(client.hasFeature("checkout_promo_banner")).toBe(
      liveSnapshot.flags.checkout_promo_banner.enabled
    );
    expect(client.getValue("checkout_promo_banner")).toBe(
      liveSnapshot.flags.checkout_promo_banner.value
    );
    expect(client.getValue("promo_discount_pct")).toBe(
      liveSnapshot.flags.promo_discount_pct.value
    );
    expect(client.hasFeature("ai_checkout_assistant")).toBe(
      liveSnapshot.flags.ai_checkout_assistant.enabled
    );
  });
});
