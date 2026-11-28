# Flag Offline Shield — 2:30 Demo Video Script

**Target Length:** 2:30 (150 seconds)  
**Tracks:** Primary — Track 04 (Flagsmith Agent Skills) · Secondary — Track 02 (AI Agents & Feature Flags)

---

## Pre-Recording Checklist

- [ ] Have your coding agent open inside the companion sample app (`flag-offline-shield-sample-app`, checked out on branch `live-demo-run` from unpatched `main`) with `.agents/skills/flag-offline-shield/` installed and live Flagsmith authenticated (`flagsmith auth status`).
- [ ] Have the Control Room running in a second browser window (`npm run dev` -> `http://localhost:3000`, `ALLOW_LOCAL_SNAPSHOT_SYNC=true` in `.env.local` if demonstrating local live sync).
- [ ] Keep `.env.local` and any API keys closed and off-screen!
- [ ] Pre-open the GitHub repo (`https://github.com/codedbyasim/flag-offline-shield-sample-app`) and the green GitHub Actions CI tab (`https://github.com/codedbyasim/flag-offline-shield/actions`) — a new live PR will be opened on the sample app during recording.

---

## Shot-by-Shot Script

### 0:00 – 0:20 | The Problem (Hook)

- **Visual:** Show `src/checkout.ts` and stale `public/flags.json` in `flag-offline-shield-sample-app` (`live-demo-run`), and run `npm test` (`test/outage-smoke.mjs`) showing it **fails (`exit 1`)** with `TypeError: fetch failed` (`connect ECONNREFUSED 127.0.0.1:59999`) against `http://127.0.0.1:59999/api/v1/`.
- **Narration:**  
  _"Feature flags make rollouts safer—until the Flagsmith API or a user's network drops and nobody wired `defaultFlags`, handled `init()` network rejections, kept `public/flags.json` in sync, or tested the outage path. I built **Flag Offline Shield**: a portable Flagsmith Agent Skill with a TypeScript AST scanner, two human approval gates, and a standalone outage verifier."_

### 0:20 – 1:15 | Live Agent Skill Run on a Separate Sample App (Track 04 Core)

- **Visual:** Inside your coding agent on `flag-offline-shield-sample-app` (branch `live-demo-run`), invoke `.agents/skills/flag-offline-shield` against live Flagsmith:
  1. Agent runs `node .agents/skills/flag-offline-shield/scripts/check-drift.mjs --src ./src --snapshot ./public/flags.json` in **one call** (which runs `flagsmith flag list --json --jq '[.[] | {name: .feature, enabled, value}]'` and scans `./src`) — highlight:
     - Single-line compact JSON (`summary` + ONLY problem rows, zero duplicated arrays)
     - Detects `4` snapshot drift items (`2` `DRIFTED`, `1` `MISSING_IN_SNAPSHOT`, `1` `STALE_IN_SNAPSHOT`)
     - Detects `1` unprotected `createFlagsmithInstance().init()` (`reasons`: `missing_defaults`, `missing_rejection_handler`) and `2` unprotected `getValue()` calls (`checkout_promo_banner` and `promo_discount_pct` with `{ skipAnalytics: true }`), plus `uncoveredFlags`, while treating `hasFeature()` as boolean and ignoring unrelated `cart.getValue("currency")`!
  2. Agent prints the **Impact Table** and STOPS at **Human Approval Gate #1**.
  3. Approve in chat -> agent creates branch `chore/flag-offline-shield-sync` (`git checkout -b chore/flag-offline-shield-sync`), runs `node .agents/skills/flag-offline-shield/scripts/bake-snapshot.mjs --out ./public/flags.json` (validates `flagsmith eval --js` before atomic write), and patches `src/checkout.ts` importing `snapshot` from `../public/flags.json` with a relative path, wiring `defaultFlags` + `try/catch` around `await client.init(...)`, and neutral inline fallbacks (`?? ""`, `?? 0`).
  4. Agent runs `node .agents/skills/flag-offline-shield/scripts/verify-outage.mjs --src ./src --snapshot ./public/flags.json --smoke "npm test"`:
     - Confirms `passed: true`, `sdkAndStaticCheck: "passed"` (0 unprotected inits/calls, 0 uncovered flags, 0 `unverified`, local mock HTTP `SERVER` control, unprotected outage `NONE`, shielded outage `DEFAULT_FLAGS` serving `3/3` flags), and `appRuntime: "passed"` (`smoke.command: "npm test"` exited `0` against `FLAGSMITH_OUTAGE_URL=http://127.0.0.1:59999/api/v1/`). Note that `notCovered` is omitted by default to save tokens and appears only with `--verbose`.
     - Sample app `npm test` (`test/outage-smoke.mjs`) now **passes (`exit 0`)**, returning `showPromo: true`, `promoCode: "FLASH20"`, `discountPct: 20`, `aiAssistant: true` during an outage.
  5. Agent re-runs `node .agents/skills/flag-offline-shield/scripts/check-drift.mjs --src ./src --snapshot ./public/flags.json --fail-on-findings` (exits `0`: `drifted: 0`, `unprotectedInits: 0`, `unprotectedCalls: 0`, `uncoveredFlags: 0`, `unknownFlags: 0`, `unverified: 0`), displays `git status --short` and full `git diff`, and STOPS at **Human Approval Gate #2**.
  6. Approve in chat -> agent commits, pushes, and opens a **new live GitHub PR** on `flag-offline-shield-sample-app` (`gh pr create`).

### 1:15 – 2:00 | Interactive Control Room & Honest Measurements (Track 02 + Track 04)

- **Visual:** Switch to `http://localhost:3000`:
  1. Point out the header status pill (`FLAGSMITH API: ONLINE`, derived from the real unprotected SDK client) and both checkout preview cards rendering the exact same `CheckoutPromoView` component (`$120/year` demo price discounted by `20%` to `$96/year`, `FLASH20`, `AI Checkout Assistant`, preview pay button), each with a single `SDK: SERVER` + latency badge in the card header and `Served live` status line.
  2. Click the large **"Simulate Flagsmith API Outage"** switch next to **"Live Outage Resilience Comparison"** -> header switches to `FLAGSMITH API: SIMULATED OUTAGE` and endpoint switches to `http://127.0.0.1:59999/api/v1/`:
     - **Left card (no `defaultFlags`):** red border, `SDK: NONE (FAILED)` header badge, **"Flags unavailable"**, full `$120/year` price, red **"Promo banner unavailable"** block, `Discount: null`, and real browser SDK error (`SDK error: Failed to fetch`; `ERR_CONNECTION_REFUSED` is visible in DevTools).
     - **Right card (hydrated `defaultFlags` from `public/flags.json`):** green border, amber `SDK: DEFAULT_FLAGS` header badge, **"Still working from offline snapshot"**, discounted `$96/year` price, `FLASH20`, `Discount: 20%`, and `AI Checkout Assistant` served from the baked snapshot.
  3. Scroll to the **Live Drift Diff Viewer** (green in-sync banner in Live CLI mode, or switch to **Demo Fixture** to show the 4 drift rows), the **Human-in-the-Loop Approval Gate** (noting intentional demo findings and snapshot-only **Approve & Sync Snapshot** / wrapped `bake-snapshot.mjs` PR command), and **Measured Payload & Token Estimates**: highlight the `77.8%` CLI byte reduction (`828 B -> 184 B` for `3` live flags) and the 3 visible summary rows (`SKILL.md`: `5,971 B` / `~1,493` est. tokens; `SKILL.md + 3 script outputs`: `8,029 B` / `~2,008` est. tokens; `SKILL.md + all references + 3 scripts`: `14,445 B` / `~3,612` est. tokens using `bytes/4`, excluding target-repo reads and `git diff`), plus the expandable **Per-file breakdown** showing `scripts/audit-flags.sh (optional, not in totals)` (`184 B` / `~46`).

### 2:00 – 2:30 | Automated Tests & Green GitHub Actions CI

- **Visual:** Switch briefly to terminal and GitHub:
  1. Run `npm test` in `flag-offline-shield` showing `66/66` tests passing across `8` test files (`pr-command`, `sync-snapshot-safety`, `outage-resilience`, `patched-app-outage`, `skill-portability`, `drift-scanner`, `cli-integration`, `adversarial`).
  2. Show the green GitHub Actions run (`Flagsmith/setup-cli@v1` running `--fail-on-findings` and `--smoke`) and the newly opened live PR on `flag-offline-shield-sample-app`.
- **Narration:**  
  _"Every claim is backed by real CLI queries, real `flagsmith/isomorphic` network tests with a local positive control, and a green CI pipeline. Copy `skills/flag-offline-shield/` into any JS/TS repo to harden your Flagsmith flags in minutes. Thanks for watching!"_
