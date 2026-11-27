# Flag Offline Shield — End-to-End Portable Skill Run Transcript

- **Recorded:** `2026-11-27T21:21:16.635Z`
- **Target Repository (Second Sample App):** https://github.com/codedbyasim/flag-offline-shield-sample-app
- **Resulting Pull Request:** https://github.com/codedbyasim/flag-offline-shield-sample-app/pull/1
- **Flagsmith Project / Environment:** Project `56861` (`Development`, live `@flagsmith/cli` v2.0.0)
- **Installed Skill Path inside Target Repo:** `.agents/skills/flag-offline-shield/` (exact copy of `skills/flag-offline-shield/` — zero dependency on `flag-offline-shield` repo scripts or Vitest)

---

## Summary (Before vs. After)

| Metric | Before Skill Run | After Skill Run |
| :--- | :---: | :---: |
| Live flags (`flagsmith flag list --json --jq`) | `3` | `3` |
| Snapshot drift items (`public/flags.json`) | `4` (2 `DRIFTED`, 1 `MISSING_IN_SNAPSHOT`, 1 `STALE_IN_SNAPSHOT`) | `0` (`3` `IN_SYNC`) |
| Unprotected SDK inits (`createFlagsmithInstance().init()`) | `1` (`src/checkout.ts:12`) | `0` |
| Unprotected Flagsmith calls | `4` (`src/checkout.ts:21,22,23,26`) | `0` |
| Non-Flagsmith `.getValue()` false positives (`cart.getValue("currency")`) | `0` | `0` |
| Standalone outage check (`verify-outage.mjs`) | — | `passed: true` (`SERVER` control + `DEFAULT_FLAGS` failover for `3/3` flags) |
| Target repo `tsc --noEmit` | Exit `0` | Exit `0` |

---

## Verbatim Command Transcript

### Step 1a: Minimal live flag inventory (`audit-flags.sh`)
```bash
bash .agents/skills/flag-offline-shield/scripts/audit-flags.sh
```
Exit code: `0`
```json
[{"enabled":true,"name":"checkout_promo_banner","value":"FLASH20"},{"enabled":true,"name":"promo_discount_pct","value":20},{"enabled":true,"name":"ai_checkout_assistant","value":null}]
```

### Step 1b: AST codebase + drift scan (`check-drift.mjs`)
```bash
node .agents/skills/flag-offline-shield/scripts/check-drift.mjs --src ./src --snapshot ./public/flags.json
```
Exit code: `0`
```json
{
  "source": "cli",
  "snapshotPath": "public/flags.json",
  "snapshotExists": true,
  "summary": {
    "liveFlags": 3,
    "inSync": 0,
    "drifted": 4,
    "scannedFiles": 1,
    "totalInits": 1,
    "unprotectedInits": 1,
    "totalCalls": 4,
    "unprotectedCalls": 4
  },
  "drift": [
    {
      "name": "checkout_promo_banner",
      "status": "DRIFTED",
      "live": {
        "enabled": true,
        "value": "FLASH20"
      },
      "local": {
        "enabled": false,
        "value": "EXPIRED10"
      }
    },
    {
      "name": "promo_discount_pct",
      "status": "DRIFTED",
      "live": {
        "enabled": true,
        "value": 20
      },
      "local": {
        "enabled": true,
        "value": 10
      }
    },
    {
      "name": "ai_checkout_assistant",
      "status": "MISSING_IN_SNAPSHOT",
      "live": {
        "enabled": true,
        "value": null
      },
      "local": null
    },
    {
      "name": "legacy_holiday_banner",
      "status": "STALE_IN_SNAPSHOT",
      "live": null,
      "local": {
        "enabled": true,
        "value": "WINTER5"
      }
    }
  ],
  "unprotectedInits": [
    {
      "file": "src/checkout.ts",
      "line": 12,
      "init": "client.init()",
      "reason": "missing defaultFlags or state in init() config"
    }
  ],
  "unprotectedCalls": [
    {
      "file": "src/checkout.ts",
      "line": 21,
      "call": "hasFeature",
      "flagName": "checkout_promo_banner",
      "reason": "missing inline fallback (?? / ||) or explicit { fallback } option"
    },
    {
      "file": "src/checkout.ts",
      "line": 22,
      "call": "getValue",
      "flagName": "checkout_promo_banner",
      "reason": "missing inline fallback (?? / ||) or explicit { fallback } option"
    },
    {
      "file": "src/checkout.ts",
      "line": 23,
      "call": "getValue",
      "flagName": "promo_discount_pct",
      "reason": "missing inline fallback (?? / ||) or explicit { fallback } option"
    },
    {
      "file": "src/checkout.ts",
      "line": 26,
      "call": "hasFeature",
      "flagName": "ai_checkout_assistant",
      "reason": "missing inline fallback (?? / ||) or explicit { fallback } option"
    }
  ]
}
```

### Step 4: Create dedicated branch (after Gate #1 approval)
```bash
git checkout -b chore/flag-offline-shield-sync
```
Exit code: `0`
```text
Switched to a new branch 'chore/flag-offline-shield-sync'
```

### Step 5: Bake validated offline snapshot (`bake-snapshot.mjs`)
```bash
node .agents/skills/flag-offline-shield/scripts/bake-snapshot.mjs --out ./public/flags.json
```
Exit code: `0`
```json
{
  "ok": true,
  "snapshotPath": "public/flags.json",
  "api": "https://edge.api.flagsmith.com/api/v1/",
  "flagCount": 3,
  "flags": [
    "ai_checkout_assistant",
    "checkout_promo_banner",
    "promo_discount_pct"
  ]
}
```

### Step 6 & Step 8: Patch `src/checkout.ts` and inspect full `git diff`
```bash
git diff
```
Exit code: `0`
```diff
diff --git a/public/flags.json b/public/flags.json
index 1feec2f..7ed548a 100644
--- a/public/flags.json
+++ b/public/flags.json
@@ -1,17 +1,17 @@
 {
   "api": "https://edge.api.flagsmith.com/api/v1/",
   "flags": {
-    "checkout_promo_banner": {
-      "enabled": false,
-      "value": "EXPIRED10"
+    "ai_checkout_assistant": {
+      "enabled": true,
+      "value": null
     },
-    "promo_discount_pct": {
+    "checkout_promo_banner": {
       "enabled": true,
-      "value": 10
+      "value": "FLASH20"
     },
-    "legacy_holiday_banner": {
+    "promo_discount_pct": {
       "enabled": true,
-      "value": "WINTER5"
+      "value": 20
     }
   }
 }
diff --git a/src/checkout.ts b/src/checkout.ts
index 51b96f8..a0a7b55 100644
--- a/src/checkout.ts
+++ b/src/checkout.ts
@@ -1,4 +1,6 @@
 import { createFlagsmithInstance } from "flagsmith/isomorphic";
+import type { IFlags } from "flagsmith/types";
+import offlineSnapshot from "../public/flags.json" with { type: "json" };
 
 class CartStore {
   private values = new Map<string, string>([["currency", "USD"]]);
@@ -7,23 +9,38 @@ class CartStore {
   }
 }
 
+function buildDefaultFlags(): IFlags {
+  const defaults: IFlags = {};
+  for (const [key, entry] of Object.entries(offlineSnapshot.flags)) {
+    defaults[key] = {
+      enabled: Boolean(entry.enabled),
+      value: entry.value ?? null,
+    };
+  }
+  return defaults;
+}
+
 export async function loadCheckoutFlags(environmentID: string) {
   const client = createFlagsmithInstance();
+  const defaultFlags = buildDefaultFlags();
+
   await client.init({
     environmentID,
     api: "https://edge.api.flagsmith.com/api/v1/",
+    defaultFlags,
     cacheFlags: false,
   });
 
   const cart = new CartStore();
   const currency = cart.getValue("currency");
 
-  const showPromo = client.hasFeature("checkout_promo_banner");
-  const promoCode = client.getValue("checkout_promo_banner");
-  const discountPct = client.getValue("promo_discount_pct", {
-    skipAnalytics: true,
-  });
-  const aiAssistant = client.hasFeature("ai_checkout_assistant");
+  const showPromo = client.hasFeature("checkout_promo_banner") ?? false;
+  const promoCode = client.getValue("checkout_promo_banner") ?? "";
+  const discountPct =
+    client.getValue("promo_discount_pct", {
+      skipAnalytics: true,
+    }) ?? 0;
+  const aiAssistant = client.hasFeature("ai_checkout_assistant") ?? false;
 
   return { currency, showPromo, promoCode, discountPct, aiAssistant };
 }
```

### Step 7a: Bundled standalone outage verification (`verify-outage.mjs`)
```bash
node .agents/skills/flag-offline-shield/scripts/verify-outage.mjs --snapshot ./public/flags.json
```
Exit code: `0`
```json
{
  "passed": true,
  "snapshotPath": "public/flags.json",
  "flagCount": 3,
  "positiveControl": {
    "passed": true,
    "apiUrl": "http://127.0.0.1:64117/api/v1/",
    "httpRequests": 1,
    "sdkSource": "SERVER"
  },
  "unprotectedOutage": {
    "apiUrl": "http://127.0.0.1:1/api/v1/",
    "sdkSource": "NONE",
    "networkError": "fetch failed (bad port)",
    "flagsReturned": 0
  },
  "shieldedOutage": {
    "apiUrl": "http://127.0.0.1:1/api/v1/",
    "sdkSource": "DEFAULT_FLAGS",
    "networkError": "fetch failed (bad port)",
    "flagsVerified": 3
  }
}
```

### Step 7b: Post-patch AST scan & drift check (`check-drift.mjs`)
```bash
node .agents/skills/flag-offline-shield/scripts/check-drift.mjs --src ./src --snapshot ./public/flags.json
```
Exit code: `0`
```json
{
  "source": "cli",
  "snapshotPath": "public/flags.json",
  "snapshotExists": true,
  "summary": {
    "liveFlags": 3,
    "inSync": 3,
    "drifted": 0,
    "scannedFiles": 1,
    "totalInits": 1,
    "unprotectedInits": 0,
    "totalCalls": 4,
    "unprotectedCalls": 0
  },
  "drift": [],
  "unprotectedInits": [],
  "unprotectedCalls": []
}
```

### Step 7c: Target repo typecheck
```bash
npm run typecheck
```
Exit code: `0`
```text
> flag-offline-shield-sample-app@1.0.0 typecheck
> tsc --noEmit
```

### Step 10: Commit, push, and open real Pull Request
```bash
git add public/flags.json src/checkout.ts
git commit -m "chore(flags): sync offline defaults and harden Flagsmith fallbacks"
git push -u origin chore/flag-offline-shield-sync
gh pr create --title "chore(flags): sync offline defaults and harden Flagsmith fallbacks" --body-file pr-body.md --base main --head chore/flag-offline-shield-sync
```
Exit code: `0`
```text
[chore/flag-offline-shield-sync 5f57d80] chore(flags): sync offline defaults and harden Flagsmith fallbacks
 2 files changed, 30 insertions(+), 13 deletions(-)
https://github.com/codedbyasim/flag-offline-shield-sample-app/pull/1
```
