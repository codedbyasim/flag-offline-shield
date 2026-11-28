import http from "node:http";
import type { AddressInfo } from "node:net";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createFlagsmithInstance, FlagSource } from "flagsmith/isomorphic";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  deriveApiConnectionStatus,
  initShieldedFlagsmith,
  initVulnerableFlagsmith,
  type SdkEvalResult,
  UNREACHABLE_API_URL,
} from "@/lib/flagsmith-clients";
import type { AuditReport, OfflineSnapshot } from "@/lib/types";

const rootDir = process.cwd();
const snapshotPath = path.join(rootDir, "public", "flags.json");
const snapshot = JSON.parse(
  fs.readFileSync(snapshotPath, "utf8")
) as OfflineSnapshot;

const OUTAGE_ENDPOINT =
  process.env.FLAGSMITH_OUTAGE_URL ||
  process.env.FLAGSMITH_OUTAGE_TEST_URL ||
  UNREACHABLE_API_URL;

describe("Flagsmith Outage Resilience (flagsmith/isomorphic: live mock control vs. dead endpoint)", () => {
  let mockServer: http.Server;
  let mockApiUrl: string;
  let requestCount = 0;

  beforeAll(async () => {
    mockServer = http.createServer((req, res) => {
      if (req.url?.startsWith("/api/v1/flags")) {
        requestCount += 1;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify([
            {
              feature: {
                id: 101,
                name: "checkout_promo_banner",
                type: "STANDARD",
              },
              enabled: true,
              feature_state_value: "LIVE_SERVER_50",
            },
            {
              feature: {
                id: 102,
                name: "promo_discount_pct",
                type: "STANDARD",
              },
              enabled: true,
              feature_state_value: 50,
            },
            {
              feature: {
                id: 103,
                name: "ai_checkout_assistant",
                type: "STANDARD",
              },
              enabled: false,
              feature_state_value: null,
            },
          ])
        );
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: "Not found" }));
    });

    await new Promise<void>((resolve) => {
      mockServer.listen(0, "127.0.0.1", () => resolve());
    });
    const { port } = mockServer.address() as AddressInfo;
    mockApiUrl = `http://127.0.0.1:${port}/api/v1/`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      mockServer.close(() => resolve());
    });
  });

  it("positive control: returns live server values when SDK endpoint is reachable", async () => {
    const beforeRequests = requestCount;

    const vulnResult = await initVulnerableFlagsmith(mockApiUrl, "test-env-key");
    const shieldResult = await initShieldedFlagsmith(
      mockApiUrl,
      snapshot.flags,
      "test-env-key"
    );

    // Confirm real HTTP requests actually hit the local mock SDK server
    expect(requestCount - beforeRequests).toBe(2);

    expect(vulnResult.source).toBe("live");
    expect(vulnResult.sdkSource).toBe("SERVER");
    expect(vulnResult.errorMessage).toBeUndefined();
    expect(vulnResult.instance.getValue("checkout_promo_banner")).toBe(
      "LIVE_SERVER_50"
    );
    expect(vulnResult.instance.getValue("promo_discount_pct")).toBe(50);
    expect(vulnResult.instance.hasFeature("ai_checkout_assistant")).toBe(false);

    expect(shieldResult.source).toBe("live");
    expect(shieldResult.sdkSource).toBe("SERVER");
    expect(shieldResult.errorMessage).toBeUndefined();
    expect(shieldResult.instance.getValue("checkout_promo_banner")).toBe(
      "LIVE_SERVER_50"
    );
    expect(shieldResult.instance.getValue("promo_discount_pct")).toBe(50);
    expect(shieldResult.instance.hasFeature("ai_checkout_assistant")).toBe(
      false
    );
  });

  it("outage: UNPROTECTED client hits a real network error and returns empty flags", async () => {
    const result = await initVulnerableFlagsmith(
      OUTAGE_ENDPOINT,
      "test-env-key"
    );

    expect(result.apiUrl).toBe(OUTAGE_ENDPOINT);
    expect(result.source).toBe("failed");
    expect(result.sdkSource).toBe("NONE");
    expect(result.errorMessage).toBeDefined();
    // Prove we got a real Node fetch/network error, NOT browser-only XMLHttpRequest error
    expect(result.errorMessage).not.toMatch(/XMLHttpRequest/i);
    expect(result.errorMessage).not.toMatch(/bad port/i);
    expect(result.errorMessage).toMatch(
      /fetch failed|ECONNREFUSED|network/i
    );

    expect(result.instance.hasFeature("checkout_promo_banner")).toBe(false);
    expect(result.instance.getValue("checkout_promo_banner")).toBeNull();
    expect(result.instance.getValue("promo_discount_pct")).toBeNull();
  });

  it("outage: SHIELDED client hits a real network error and falls back to baked public/flags.json defaults", async () => {
    expect(Object.keys(snapshot.flags).length).toBeGreaterThan(0);

    const result = await initShieldedFlagsmith(
      OUTAGE_ENDPOINT,
      snapshot.flags,
      "test-env-key"
    );

    expect(result.apiUrl).toBe(OUTAGE_ENDPOINT);
    expect(result.source).toBe("offline-default");
    expect(result.sdkSource).toBe("DEFAULT_FLAGS");
    expect(result.errorMessage).toBeDefined();
    expect(result.errorMessage).not.toMatch(/XMLHttpRequest/i);
    expect(result.errorMessage).not.toMatch(/bad port/i);
    expect(result.errorMessage).toMatch(
      /fetch failed|ECONNREFUSED|network/i
    );

    expect(result.instance.hasFeature("checkout_promo_banner")).toBe(
      snapshot.flags.checkout_promo_banner.enabled
    );
    expect(result.instance.getValue("checkout_promo_banner")).toBe(
      snapshot.flags.checkout_promo_banner.value
    );
    expect(result.instance.getValue("promo_discount_pct")).toBe(
      snapshot.flags.promo_discount_pct.value
    );
    expect(result.instance.hasFeature("ai_checkout_assistant")).toBe(
      snapshot.flags.ai_checkout_assistant.enabled
    );
  });

  it("default UNREACHABLE_API_URL fails with ECONNREFUSED (not bad port)", async () => {
    expect(UNREACHABLE_API_URL).toBe("http://127.0.0.1:59999/api/v1/");

    const rawClient = createFlagsmithInstance();
    let rawError: unknown = null;
    try {
      await rawClient.init({
        environmentID: "test-env-key",
        api: UNREACHABLE_API_URL,
        enableLogs: false,
        onError: (err) => {
          rawError = err;
        },
      });
    } catch (err) {
      rawError = err;
    }

    const effectiveRaw = rawError ?? rawClient.loadingState?.error;
    expect(effectiveRaw).toBeInstanceOf(Error);
    const cause = (effectiveRaw as Error & { cause?: { code?: string; message?: string } })?.cause;
    expect(cause?.code).toBe("ECONNREFUSED");
    expect(cause?.message ?? "").not.toMatch(/bad port/i);

    const vulnResult = await initVulnerableFlagsmith(
      UNREACHABLE_API_URL,
      "test-env-key"
    );
    expect(vulnResult.errorMessage).toMatch(/ECONNREFUSED/i);
    expect(vulnResult.errorMessage).not.toMatch(/bad port/i);

    const shieldedResult = await initShieldedFlagsmith(
      UNREACHABLE_API_URL,
      snapshot.flags,
      "test-env-key"
    );
    expect(shieldedResult.errorMessage).toMatch(/ECONNREFUSED/i);
    expect(shieldedResult.errorMessage).not.toMatch(/bad port/i);
  });
});

describe("deriveApiConnectionStatus", () => {
  const fakeInstance = createFlagsmithInstance();

  function makeResult(overrides: Partial<SdkEvalResult>): SdkEvalResult {
    return {
      instance: fakeInstance,
      source: "live",
      sdkSource: FlagSource.SERVER,
      apiUrl: "https://edge.api.flagsmith.com/api/v1/",
      latencyMs: 12,
      ...overrides,
    };
  }

  it("returns CHECKING while loading or before a result arrives", () => {
    expect(
      deriveApiConnectionStatus({
        simulateOutage: false,
        loading: true,
        unprotectedResult: null,
      })
    ).toBe("CHECKING");
    expect(
      deriveApiConnectionStatus({
        simulateOutage: true,
        loading: true,
        unprotectedResult: makeResult({ source: "failed", sdkSource: FlagSource.NONE }),
      })
    ).toBe("CHECKING");
    expect(
      deriveApiConnectionStatus({
        simulateOutage: false,
        loading: false,
        unprotectedResult: null,
      })
    ).toBe("CHECKING");
  });

  it("returns ONLINE only when sdkSource is SERVER with no error", () => {
    expect(
      deriveApiConnectionStatus({
        simulateOutage: false,
        loading: false,
        unprotectedResult: makeResult({ sdkSource: FlagSource.SERVER }),
      })
    ).toBe("ONLINE");
  });

  it("returns UNREACHABLE when toggle is off and the unprotected client failed", () => {
    expect(
      deriveApiConnectionStatus({
        simulateOutage: false,
        loading: false,
        unprotectedResult: makeResult({
          source: "failed",
          sdkSource: FlagSource.NONE,
          errorMessage: "fetch failed (connect ECONNREFUSED 127.0.0.1:59999)",
        }),
      })
    ).toBe("UNREACHABLE");
    expect(
      deriveApiConnectionStatus({
        simulateOutage: false,
        loading: false,
        unprotectedResult: makeResult({
          sdkSource: FlagSource.SERVER,
          errorMessage: "unexpected error",
        }),
      })
    ).toBe("UNREACHABLE");
  });

  it("returns SIMULATED_OUTAGE when toggle is on and finished loading", () => {
    expect(
      deriveApiConnectionStatus({
        simulateOutage: true,
        loading: false,
        unprotectedResult: makeResult({
          source: "failed",
          sdkSource: FlagSource.NONE,
          errorMessage: "fetch failed (connect ECONNREFUSED 127.0.0.1:59999)",
        }),
      })
    ).toBe("SIMULATED_OUTAGE");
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
    expect(report.summary.liveFlags).toBe(3);
    expect(report.summary.inSync).toBe(1);
    expect(report.summary.drifted).toBe(3);
    expect(report.summary.unprotectedInits).toBe(1);
    expect(report.summary.unprotectedCalls).toBe(1);

    const byName = new Map(report.drift.map((f) => [f.name, f.status]));
    expect(byName.get("checkout_promo_banner")).toBe("DRIFTED");
    expect(byName.has("dark_mode_v2")).toBe(false);
    expect(byName.get("ai_checkout_assistant")).toBe("MISSING_IN_SNAPSHOT");
    expect(byName.get("legacy_banner")).toBe("STALE_IN_SNAPSHOT");
  });
});
