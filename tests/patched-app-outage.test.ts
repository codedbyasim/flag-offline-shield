import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { getPatchedCheckoutFlags } from "../fixtures/patched-app/src/client";
import type { OfflineSnapshot } from "@/lib/types";

const ROOT_DIR = process.cwd();
const SNAPSHOT_PATH = path.join(ROOT_DIR, "public", "flags.json");
const PATCHED_CLIENT_PATH = path.join(
  ROOT_DIR,
  "fixtures",
  "patched-app",
  "src",
  "client.ts"
);
const OUTAGE_URL =
  process.env.FLAGSMITH_OUTAGE_URL || "http://127.0.0.1:59999/api/v1/";

const snapshot = JSON.parse(
  fs.readFileSync(SNAPSHOT_PATH, "utf8")
) as OfflineSnapshot;

const requireFromRepo = createRequire(path.join(ROOT_DIR, "package.json"));
const flagsmithIsomorphicUrl = pathToFileURL(
  requireFromRepo.resolve("flagsmith/isomorphic")
).href;

async function loadMutatedPatchedModule(mutatedTsSource: string) {
  const rewritten = mutatedTsSource
    .replace(/"flagsmith\/isomorphic"/g, JSON.stringify(flagsmithIsomorphicUrl))
    .replace(
      /import\s+snapshot\s+from\s+"[^"]*public\/flags\.json";/,
      `const snapshot = ${JSON.stringify(snapshot)};`
    );

  const compiled = ts.transpileModule(rewritten, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fos-patched-mut-"));
  try {
    const tmpFile = path.join(tmpDir, "client.mjs");
    fs.writeFileSync(tmpFile, compiled.outputText, "utf8");
    return (await import(`${pathToFileURL(tmpFile).href}?t=${Date.now()}`)) as {
      getPatchedCheckoutFlags: typeof getPatchedCheckoutFlags;
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

describe("Patched-app outage smoke test (exercises fixtures/patched-app/src)", () => {
  it("serves baked public/flags.json values during outage via FLAGSMITH_OUTAGE_URL", async () => {
    const result = await getPatchedCheckoutFlags("outage-test-env", OUTAGE_URL);

    expect(result.sdkSource).toBe("DEFAULT_FLAGS");
    expect(result.showPromoBanner).toBe(
      snapshot.flags.checkout_promo_banner.enabled
    );
    expect(result.promoBanner).toBe(
      snapshot.flags.checkout_promo_banner.value
    );
    expect(result.discountPct).toBe(snapshot.flags.promo_discount_pct.value);
    expect(result.aiAssistant).toBe(
      snapshot.flags.ai_checkout_assistant.enabled
    );
  });

  it("FAILS outage assertions if defaultFlags is removed", async () => {
    const original = fs.readFileSync(PATCHED_CLIENT_PATH, "utf8");
    const withoutDefaults = original.replace(
      /\s*defaultFlags:\s*buildDefaultFlags\(snapshot\.flags\),/,
      ""
    );
    expect(withoutDefaults).not.toBe(original);

    const mod = await loadMutatedPatchedModule(withoutDefaults);
    const result = await mod.getPatchedCheckoutFlags(
      "outage-test-env",
      OUTAGE_URL
    );

    expect(result.sdkSource).toBe("NONE");
    expect(result.showPromoBanner).not.toBe(
      snapshot.flags.checkout_promo_banner.enabled
    );
    expect(result.promoBanner).not.toBe(
      snapshot.flags.checkout_promo_banner.value
    );
    expect(result.discountPct).not.toBe(
      snapshot.flags.promo_discount_pct.value
    );
  });

  it("FAILS (rejects) during outage if try/catch around client.init() is removed", async () => {
    const original = fs.readFileSync(PATCHED_CLIENT_PATH, "utf8");
    const withoutTryCatch = original.replace(
      /try\s*\{\s*(await client\.init\(\{[\s\S]*?\}\);)\s*\}\s*catch\s*\{[\s\S]*?\}/,
      "$1"
    );
    expect(withoutTryCatch).not.toBe(original);

    const mod = await loadMutatedPatchedModule(withoutTryCatch);
    await expect(
      mod.getPatchedCheckoutFlags("outage-test-env", OUTAGE_URL)
    ).rejects.toThrow();
  });
});
