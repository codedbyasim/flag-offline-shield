# Flag Offline Shield — 2–3 Minute Demo Video Script & Checklist

**Target Length:** 2:30 (150 seconds)  
**Tracks Highlighted:** Track 04 (Flagsmith Agent Skills) & Track 02 (AI Agents & Feature Flags)

---

## Pre-Recording Checklist
- [ ] Run `npm run dev` and open `http://localhost:3000` in a clean browser window (1280×720 or 1920×1080, dark mode).
- [ ] Open a second terminal tab ready with:
  - `npm run audit:flags`
  - `FLAGSMITH_API_URL=http://127.0.0.1:1/api/v1/ npm test`
  - `npm run pr:dry-run`
- [ ] Verify `public/flags.json` and `docs/token-benchmark.json` are present.
- [ ] Close any tabs containing `.env.local` or API keys so no secrets appear on camera!

---

## Shot-by-Shot Script

### 0:00 – 0:25 | The Problem (Hook)
- **Visual:** Show the Flag Offline Shield Control Room (`http://localhost:3000`) with `FLAGSMITH API: ONLINE` green pill.
- **Narration:**  
  *"Feature flags make rollouts safe—until the Flagsmith API or a user's network drops and nobody verified offline fallbacks. Naive AI agents also burn thousands of tokens dumping raw Flagsmith JSON. I built **Flag Offline Shield**: an official-standard Flagsmith Agent Skill and interactive resilience control room."*

### 0:25 – 1:00 | Live Outage Kill-Switch (Before vs. After)
- **Visual:** Click **"Simulate Flagsmith API Outage"** toggle in the Top Control Bar.
  - Status pill turns pulsing red: `FLAGSMITH API: SIMULATED OUTAGE`.
  - Active endpoint switches to `http://127.0.0.1:1/api/v1/`.
  - **Left Card (Unprotected App)** immediately crashes inside its React Error Boundary (`TypeError — Checkout Banner Crashed`).
  - **Right Card (Shielded App)** displays amber `"Serving Baked Offline Defaults"` pill and keeps the Checkout Promo Banner 100% functional with zero crashes.
- **Narration:**  
  *"This isn't a mock state—toggling Outage genuinely routes both real Flagsmith SDK instances to an unreachable localhost endpoint. Without `defaultFlags`, the unprotected checkout crashes. With Flag Offline Shield's baked `public/flags.json`, the shielded app fails over seamlessly with zero downtime."*

### 1:00 – 1:35 | Live Drift Diff & Human Approval Gate (Track 02)
- **Visual:** Scroll to **Live Drift Diff Viewer** → click **Demo Fixture** (or **Live CLI**) → click **"Run Low-Token CLI Audit"**. Show `DRIFTED`, `IN SYNC`, `MISSING`, and `STALE LOCAL` badges.
- **Visual:** Pan to **Human-in-the-Loop Approval Gate**. Show detected unprotected call sites (`file:line`), click **"Preview `gh pr create` Command"**, then click **"Approve & Sync Snapshot"**.
- **Narration:**  
  *"Under the hood, our skill runs `check-drift.mjs` using Flagsmith's CLI `--json --jq` filter. Crucially, the agent never silently edits code or opens a PR—it pauses at a mandatory Human Approval Gate showing exact unprotected call sites and drift before baking `public/flags.json`."*

### 1:35 – 2:05 | Token Efficiency Benchmark (Track 04)
- **Visual:** Highlight the **Token Efficiency Benchmark Card** (`94.8% Tokens Saved`, `3,252` → `169` tokens) and click **Copy** on the exact `--json --jq` CLI command.
- **Narration:**  
  *"For Track 04 token efficiency, our automated benchmark proves that projecting only `{name, enabled, value}` via `--json --jq` cuts payload size by **94.8%**—from 3,252 tokens down to just 169 tokens."*

### 2:05 – 2:30 | Automated Outage Tests, CI/CD & Official Skill Portability
- **Visual:** Switch briefly to terminal and run:
  1. `FLAGSMITH_API_URL=http://127.0.0.1:1/api/v1/ npm test` (4/4 tests green in < 1s)
  2. `npm run pr:dry-run` (shows human-gated PR body preview)
  3. Briefly show `skills/flag-offline-shield/SKILL.md` and `.github/workflows/flag-offline-shield.yml` (`Flagsmith/setup-cli@v1`).
- **Narration:**  
  *"Every PR is guarded by Vitest outage resilience tests and a GitHub Action powered by `Flagsmith/setup-cli@v1`. And `skills/flag-offline-shield/` is 100% self-contained—ready to merge straight into the official Flagsmith skills repository. Thanks for watching!"*
