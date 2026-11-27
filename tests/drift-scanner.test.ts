import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { AuditReport } from "@/lib/types";

describe("Low-Token Drift & Fallback Scanner (check-drift.mjs)", () => {
  it("accurately classifies drift statuses and unprotected SDK call sites/inits", () => {
    const rootDir = process.cwd();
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
      { encoding: "utf8" }
    );

    const report = JSON.parse(stdout) as AuditReport;
    expect(report.source).toBe("fixture");
    expect(report.snapshotExists).toBe(true);
    expect(report.liveCount).toBe(3);
    expect(report.inSyncCount).toBe(1);
    expect(report.driftCount).toBe(3);
    expect(report.unprotectedInits).toBe(1);
    expect(report.unprotectedCalls).toBe(2);

    const byName = Object.fromEntries(report.flags.map((f) => [f.name, f.status]));
    expect(byName).toEqual({
      checkout_promo_banner: "DRIFTED",
      dark_mode_v2: "IN_SYNC",
      ai_checkout_assistant: "MISSING_IN_SNAPSHOT",
      legacy_banner: "STALE_IN_SNAPSHOT",
    });
  });
});
