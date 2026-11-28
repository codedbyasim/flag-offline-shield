import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ROOT_DIR = process.cwd();
const SKILL_SRC_DIR = path.join(ROOT_DIR, "skills", "flag-offline-shield");

describe("Portable skill folder verification (copied into a separate repo)", () => {
  let isolatedRepoDir: string;
  let copiedSkillDir: string;

  beforeAll(() => {
    isolatedRepoDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "flag-offline-shield-portable-")
    );
    copiedSkillDir = path.join(
      isolatedRepoDir,
      ".agents",
      "skills",
      "flag-offline-shield"
    );

    // Copy ONLY skills/flag-offline-shield into the isolated repo
    fs.cpSync(SKILL_SRC_DIR, copiedSkillDir, { recursive: true });

    // Create minimal target repo structure + symlink node_modules (for typescript & flagsmith/isomorphic)
    fs.writeFileSync(
      path.join(isolatedRepoDir, "package.json"),
      JSON.stringify({ name: "isolated-target-app", version: "1.0.0" }, null, 2),
      "utf8"
    );
    fs.symlinkSync(
      path.join(ROOT_DIR, "node_modules"),
      path.join(isolatedRepoDir, "node_modules"),
      process.platform === "win32" ? "junction" : "dir"
    );

    fs.mkdirSync(path.join(isolatedRepoDir, "src"), { recursive: true });
    fs.mkdirSync(path.join(isolatedRepoDir, "public"), { recursive: true });

    fs.writeFileSync(
      path.join(isolatedRepoDir, "src", "app.ts"),
      `import { createFlagsmithInstance } from "flagsmith/isomorphic";
export async function boot() {
  const client = createFlagsmithInstance();
  await client.init({ environmentID: "env-key", api: "https://edge.api.flagsmith.com/api/v1/" });
  return client.getValue("checkout_promo_banner");
}
`,
      "utf8"
    );

    fs.writeFileSync(
      path.join(isolatedRepoDir, "public", "flags.json"),
      JSON.stringify(
        {
          api: "https://edge.api.flagsmith.com/api/v1/",
          flags: {
            checkout_promo_banner: { enabled: true, value: "FLASH20" },
            promo_discount_pct: { enabled: true, value: 20 },
          },
        },
        null,
        2
      ),
      "utf8"
    );

    fs.writeFileSync(
      path.join(isolatedRepoDir, "live.json"),
      JSON.stringify([
        { name: "checkout_promo_banner", enabled: true, value: "FLASH20" },
        { name: "promo_discount_pct", enabled: true, value: 25 },
      ]),
      "utf8"
    );
  });

  afterAll(() => {
    fs.rmSync(isolatedRepoDir, { recursive: true, force: true });
  });

  it("includes LICENSE, slim SKILL.md (<6KB), references/, and environment document warning", () => {
    expect(fs.existsSync(path.join(copiedSkillDir, "LICENSE"))).toBe(true);
    const skillMd = fs.readFileSync(path.join(copiedSkillDir, "SKILL.md"), "utf8");
    const skillBytes = Buffer.byteLength(skillMd, "utf8");
    expect(skillBytes).toBeLessThan(6000);

    expect(skillMd).toContain("scripts/audit-flags.sh");
    expect(skillMd).toContain("scripts/check-drift.mjs");
    expect(skillMd).toContain("scripts/bake-snapshot.mjs");
    expect(skillMd).toContain("scripts/verify-outage.mjs");
    expect(skillMd).toContain("references/troubleshooting-and-rollback.md");
    expect(skillMd).toContain("references/scanner-limitations.md");
    expect(skillMd).not.toContain("npm run audit:flags");
    expect(skillMd).not.toContain("npm run benchmark:tokens");
    expect(skillMd).toMatch(/environment document/i);
    expect(skillMd).toMatch(/NEVER commit/i);

    const rollbackDoc = fs.readFileSync(
      path.join(copiedSkillDir, "references", "troubleshooting-and-rollback.md"),
      "utf8"
    );
    expect(rollbackDoc).toMatch(/Rollback/i);
    const limitsDoc = fs.readFileSync(
      path.join(copiedSkillDir, "references", "scanner-limitations.md"),
      "utf8"
    );
    expect(limitsDoc).toMatch(/Does NOT Detect/i);
  });

  it("runs copied check-drift.mjs and verify-outage.mjs inside the isolated repo with zero dependency on host repo", () => {
    const driftRes = spawnSync(
      process.execPath,
      [
        path.join(copiedSkillDir, "scripts", "check-drift.mjs"),
        "--src",
        "./src",
        "--snapshot",
        "./public/flags.json",
        "--live-file",
        "./live.json",
      ],
      { cwd: isolatedRepoDir, encoding: "utf8" }
    );
    expect(driftRes.status).toBe(0);
    expect(driftRes.stdout.trim()).not.toContain("\n");
    const drift = JSON.parse(driftRes.stdout);
    expect(drift.summary.drifted).toBe(1);
    expect(drift.summary.unprotectedInits).toBe(1);
    expect(drift.summary.unprotectedCalls).toBe(1);

    // 1. Before patching app.ts: verify-outage.mjs MUST fail (unprotected init in --src)
    const unpatchedOutageRes = spawnSync(
      process.execPath,
      [
        path.join(copiedSkillDir, "scripts", "verify-outage.mjs"),
        "--src",
        "./src",
        "--snapshot",
        "./public/flags.json",
      ],
      { cwd: isolatedRepoDir, encoding: "utf8" }
    );
    expect(unpatchedOutageRes.status).not.toBe(0);
    expect(unpatchedOutageRes.stdout.trim()).not.toContain("\n");
    const unpatchedReport = JSON.parse(unpatchedOutageRes.stdout);
    expect(unpatchedReport.passed).toBe(false);
    expect(unpatchedReport.appCodeScan.unprotectedInits).toHaveLength(1);
    expect(unpatchedReport.notCovered).toBeUndefined();

    // 2. Missing --src MUST fail
    const missingSrcRes = spawnSync(
      process.execPath,
      [
        path.join(copiedSkillDir, "scripts", "verify-outage.mjs"),
        "--snapshot",
        "./public/flags.json",
      ],
      { cwd: isolatedRepoDir, encoding: "utf8" }
    );
    expect(missingSrcRes.status).not.toBe(0);
    expect(missingSrcRes.stderr).toMatch(/--src.*required/i);

    // 3. Patch app.ts with defaultFlags ONLY (no try/catch) -> verify-outage.mjs MUST STILL FAIL
    fs.writeFileSync(
      path.join(isolatedRepoDir, "src", "app.ts"),
      `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import snapshot from "../public/flags.json" with { type: "json" };
export async function boot() {
  const client = createFlagsmithInstance();
  await client.init({
    environmentID: "env-key",
    api: "https://edge.api.flagsmith.com/api/v1/",
    defaultFlags: snapshot.flags,
  });
  return client.getValue("checkout_promo_banner") ?? "";
}
`,
      "utf8"
    );

    const noCatchRes = spawnSync(
      process.execPath,
      [
        path.join(copiedSkillDir, "scripts", "verify-outage.mjs"),
        "--src",
        "./src",
        "--snapshot",
        "./public/flags.json",
      ],
      { cwd: isolatedRepoDir, encoding: "utf8" }
    );
    expect(noCatchRes.status).not.toBe(0);
    const noCatchReport = JSON.parse(noCatchRes.stdout);
    expect(noCatchReport.passed).toBe(false);
    expect(noCatchReport.appCodeScan.unprotectedInits).toHaveLength(1);
    expect(noCatchReport.appCodeScan.unprotectedInits[0].reason).toMatch(
      /try\/catch|\.catch\(\)/i
    );

    // 4. Patch app.ts with defaultFlags AND try/catch -> verify-outage.mjs MUST PASS
    fs.writeFileSync(
      path.join(isolatedRepoDir, "src", "app.ts"),
      `import { createFlagsmithInstance } from "flagsmith/isomorphic";
import snapshot from "../public/flags.json" with { type: "json" };
export async function boot() {
  const client = createFlagsmithInstance();
  try {
    await client.init({
      environmentID: "env-key",
      api: "https://edge.api.flagsmith.com/api/v1/",
      defaultFlags: snapshot.flags,
    });
  } catch {
    // defaultFlags remain active on outage
  }
  return client.getValue("checkout_promo_banner") ?? "";
}
`,
      "utf8"
    );

    const outageRes = spawnSync(
      process.execPath,
      [
        path.join(copiedSkillDir, "scripts", "verify-outage.mjs"),
        "--src",
        "./src",
        "--snapshot",
        "./public/flags.json",
      ],
      { cwd: isolatedRepoDir, encoding: "utf8" }
    );
    expect(outageRes.status).toBe(0);
    expect(outageRes.stdout.trim()).not.toContain("\n");
    const outage = JSON.parse(outageRes.stdout);
    expect(outage.passed).toBe(true);
    expect(outage.sdkAndStaticCheck).toBe("passed");
    expect(outage.appRuntime).toBe("not_run");
    expect(outage.appCodeScan.unprotectedInits).toHaveLength(0);
    expect(outage.positiveControl.sdkSource).toBe("SERVER");
    expect(outage.unprotectedOutage.sdkSource).toBe("NONE");
    expect(outage.shieldedOutage.sdkSource).toBe("DEFAULT_FLAGS");
    expect(outage.shieldedOutage.flagsVerified).toBe(2);
    expect(outage.notCovered).toBeUndefined();

    // 4b. With --verbose, verify-outage.mjs includes notCovered
    const verboseOutageRes = spawnSync(
      process.execPath,
      [
        path.join(copiedSkillDir, "scripts", "verify-outage.mjs"),
        "--src",
        "./src",
        "--snapshot",
        "./public/flags.json",
        "--verbose",
      ],
      { cwd: isolatedRepoDir, encoding: "utf8" }
    );
    expect(verboseOutageRes.status).toBe(0);
    const verboseOutage = JSON.parse(verboseOutageRes.stdout);
    expect(Array.isArray(verboseOutage.notCovered)).toBe(true);
    expect(verboseOutage.notCovered.length).toBeGreaterThan(0);

    // 5. Directory with TS file(s) but 0 Flagsmith SDK inits MUST FAIL
    const zeroInitDir = path.join(isolatedRepoDir, "zero-init-src");
    fs.mkdirSync(zeroInitDir, { recursive: true });
    fs.writeFileSync(
      path.join(zeroInitDir, "index.ts"),
      `export const version = "1.0.0";\n`,
      "utf8"
    );

    const zeroInitRes = spawnSync(
      process.execPath,
      [
        path.join(copiedSkillDir, "scripts", "verify-outage.mjs"),
        "--src",
        "./zero-init-src",
        "--snapshot",
        "./public/flags.json",
      ],
      { cwd: isolatedRepoDir, encoding: "utf8" }
    );
    expect(zeroInitRes.status).not.toBe(0);
    const zeroInitReport = JSON.parse(zeroInitRes.stdout);
    expect(zeroInitReport.passed).toBe(false);
    expect(zeroInitReport.appCodeScan.totalInits).toBe(0);
    expect(zeroInitReport.reason).toMatch(/0 Flagsmith SDK inits/i);
  });
});
