# Flag Offline Shield — 2:30 Demo Video Script

**Target Length:** 2:30 (150 seconds)  
**Tracks:** Primary — Track 04 (Flagsmith Agent Skills) · Secondary — Track 02 (AI Agents & Feature Flags)

---

## Pre-Recording Checklist
- [ ] Have your coding agent open inside the companion sample app (`flag-offline-shield-sample-app`, reset to `main` or on a fresh demo branch) with `.agents/skills/flag-offline-shield/` installed and live Flagsmith authenticated (`flagsmith auth status`).
- [ ] Have the Control Room running in a second browser window (`npm run dev` -> `http://localhost:3000`, `ALLOW_LOCAL_SNAPSHOT_SYNC=true` in `.env.local` if demonstrating local live sync).
- [ ] Keep `.env.local` and any API keys closed and off-screen!
- [ ] Pre-open the real GitHub PR (`https://github.com/codedbyasim/flag-offline-shield-sample-app/pull/1`) and green GitHub Actions workflow run in browser tabs.

---

## Shot-by-Shot Script

### 0:00 – 0:20 | The Problem (Hook)
- **Visual:** Show `src/checkout.ts` and stale `public/flags.json` in `flag-offline-shield-sample-app`.
- **Narration:**  
  *"Feature flags make rollouts safer—until the Flagsmith API or a user's network drops and nobody wired `defaultFlags`, kept `public/flags.json` in sync, or tested the outage path. I built **Flag Offline Shield**: a portable Flagsmith Agent Skill with a TypeScript AST scanner, two human approval gates, and a standalone outage verifier."*

### 0:20 – 1:15 | Live Agent Skill Run on a Separate Sample App (Track 04 Core)
- **Visual:** Inside your coding agent on `flag-offline-shield-sample-app`, invoke the copied `.agents/skills/flag-offline-shield` skill against live Flagsmith:
  1. Agent runs `bash .agents/skills/flag-offline-shield/scripts/audit-flags.sh` (`flagsmith flag list --json --jq '[.[] | {name: .feature, enabled, value}]'`) — show the compact 184-byte JSON output for the 3 live flags.
  2. Agent runs `node .agents/skills/flag-offline-shield/scripts/check-drift.mjs --src ./src --snapshot ./public/flags.json` — highlight:
     - Compact output (`summary` + ONLY problem rows, zero duplicated arrays)
     - Detects `4` snapshot drift items (`DRIFTED`, `MISSING_IN_SNAPSHOT`, `STALE_IN_SNAPSHOT`)
     - Detects `1` unprotected `createFlagsmithInstance().init()` and `4` unprotected Flagsmith calls (including `{ skipAnalytics: true }` not fooled as a fallback), while ignoring unrelated `cart.getValue("currency")`!
  3. Agent prints the **Impact Table** and STOPS at **Human Approval Gate #1**.
  4. Approve in chat -> agent branches (`chore/flag-offline-shield-sync`), runs `scripts/bake-snapshot.mjs` (validates `flagsmith eval --js` before atomic write), patches `src/checkout.ts` with `defaultFlags` from `public/flags.json` + neutral inline fallbacks (`?? ""`, `?? 0`, or `{ fallback: true }` on `hasFeature` only when failing open).
  5. Agent runs bundled standalone `scripts/verify-outage.mjs --snapshot ./public/flags.json` (no Vitest needed): show `passed: true`, local mock HTTP server positive control (`sdkSource: "SERVER"`), unprotected outage (`sdkSource: "NONE"`, real `fetch failed`), and shielded outage (`sdkSource: "DEFAULT_FLAGS"`, `3/3` flags verified).
  6. Agent re-runs `check-drift.mjs` (`drifted: 0`, `unprotectedInits: 0`, `unprotectedCalls: 0`), displays `git diff`, and STOPS at **Human Approval Gate #2**.
  7. Approve in chat -> agent commits, pushes, and opens the real PR (`https://github.com/codedbyasim/flag-offline-shield-sample-app/pull/1`).

### 1:15 – 2:00 | Interactive Control Room & Honest Measurements (Track 02 + Track 04)
- **Visual:** Switch to `http://localhost:3000`:
  1. Show both cards rendering the exact same `CheckoutPromoView` component with `SDK: SERVER` badges while online.
  2. Toggle **"Simulate Flagsmith API Outage"** -> endpoint switches to `http://127.0.0.1:1/api/v1/`:
     - **Left card (no `defaultFlags`):** badge updates from real SDK state to `SDK: NONE (FAILED)` with the real network error and unavailable flags.
     - **Right card (hydrated `defaultFlags` from `public/flags.json`):** badge updates from real SDK state to `SDK: DEFAULT_FLAGS` and continues serving `FLASH20`, `20%`, and `AI Checkout Assistant` from the baked snapshot.
  3. Scroll to **Measured Payload & Token Estimates** card: highlight real measured numbers (`828 B -> 184 B` for 3 live flags, `77.8%` byte reduction, plus full demo run breakdown totaling `15,176 B` / `~3,794` estimated tokens using `bytes/4`).

### 2:00 – 2:30 | Automated Tests & Green GitHub Actions CI
- **Visual:** Switch briefly to terminal and GitHub:
  1. Run `npm test` showing all Vitest suites passing (`outage-resilience`, `drift-scanner` 6 AST fixtures + self-scan, `cli-integration` exit-0 failure guards, `skill-portability`, `sync-snapshot-safety`).
  2. Show the green GitHub Actions run (`Flagsmith/setup-cli@v1`) and the opened sample-app PR.
- **Narration:**  
  *"Every claim is backed by real CLI queries, real `flagsmith/isomorphic` network tests with a local positive control, and a green CI pipeline. Copy `skills/flag-offline-shield/` into any JS/TS repo to harden your Flagsmith flags in minutes. Thanks for watching!"*
