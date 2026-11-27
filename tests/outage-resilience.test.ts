import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  initShieldedFlagsmith,
  initVulnerableFlagsmith,
  UNREACHABLE_API_URL,
} from "@/lib/flagsmith-clients";
import type { AuditReport, OfflineSnapshot } from "@/lib/types";

const rootDir = process.cwd();
const snapshotPath = path.join(rootDir, "public", "flags.json");
const snapshot = JSON.parse(
  fs.readFileSync(snapshotPath, "utf8")
) as OfflineSnapshot;

describe("Flagsmith Outage Resilience (FLAGSMITH_API_URL=http://127.0.0.1:1/api/v1/)", () => {
  it("proves the UNPROTECTED client fails on outage and leaves flag values undefined", async () => {
    const result = await initVulnerableFlagsmith(true);

    expect(result.apiUrl).toBe(UNREACHABLE_API_URL);
    expect(result.source).toBe("failed");

    const promoValue = result.instance.getValue("checkout_promo_banner");
    expect(promoValue).toBeNull();

    // Unprotected consumer attempting string operation without fallback crashes
    expect(() => (promoValue as unknown as string).toUpperCase()).toThrow(
      TypeError
    );
  });

  it("proves the SHIELDED client survives API outage with zero crashes using public/flags.json", async () => {
    const result = await initShieldedFlagsmith(true, snapshot.flags);

    expect(result.apiUrl).toBe(UNREACHABLE_API_URL);
    expect(result.source).toBe("offline-default");

    expect(result.instance.hasFeature("checkout_promo_banner")).toBe(true);
    expect(result.instance.getValue("checkout_promo_banner")).toBe(
      snapshot.flags.checkout_promo_banner.value
    );
    expect(result.instance.getValue("promo_discount_pct")).toBe(
      snapshot.flags.promo_discount_pct.value
    );
    expect(result.instance.hasFeature("ai_checkout_assistant")).toBe(true);
  });
});

describe("Flag Offline Shield Low-Token Drift Scanner (check-drift.mjs)", () => {
  it("accurately classifies IN_SYNC, DRIFTED, MISSING_IN_SNAPSHOT, STALE_IN_SNAPSHOT and unprotected calls", () => {
    const scriptPath = path.join(
      rootDir,
      "skills",
      "flag-offline-shield",
      "scripts",
      "check-drift.mjs"
    );

    const stdout = execFileSync(
      process.execPath,
      [
        scriptPath,
        "--src",
        path.join(rootDir, "fixtures", "sample-app", "src"),
        "--snapshot",
        path.join(rootDir, "fixtures", "sample-app", "public", "flags.json"),
        "--live-file",
        path.join(
          rootDir,
          "fixtures",
          "sample-app",
          "live-flags.fixture.json"
        ),
      ],
      { cwd: rootDir, encoding: "utf8" }
    );

    const report = JSON.parse(stdout) as AuditReport;

    expect(report.source).toBe("fixture");
    expect(report.liveCount).toBe(3);
    expect(report.inSyncCount).toBe(1);
    expect(report.driftCount).toBe(3);
    expect(report.unprotectedInits).toBe(1);
    expect(report.unprotectedCalls).toBe(2);

    const byName = new Map(report.flags.map((f) => [f.name, f.status]));
    expect(byName.get("checkout_promo_banner")).toBe("DRIFTED");
    expect(byName.get("dark_mode_v2")).toBe("IN_SYNC");
    expect(byName.get("ai_checkout_assistant")).toBe("MISSING_IN_SNAPSHOT");
    expect(byName.get("legacy_banner")).toBe("STALE_IN_SNAPSHOT");
  });
});
