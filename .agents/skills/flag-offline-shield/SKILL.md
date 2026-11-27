---
name: flag-offline-shield
description: Audits a codebase for missing Flagsmith offline fallbacks, detects drift against live flags using low-token CLI --json --jq queries, bakes fresh offline default snapshots, verifies outage resilience, and opens a human-approved GitHub PR.
---
# Flag Offline Shield

End-to-end defensive coding, drift detection, and offline resilience workflow for Flagsmith-powered applications.

## Prerequisites
- [Flagsmith CLI v2+](https://docs.flagsmith.com/integrating-with-flagsmith/CLI) (`npm install -g @flagsmith/cli`)
- Project bound via `flagsmith init` (writes `flagsmith.json`) and authenticated via `flagsmith login` or `FLAGSMITH_API_KEY`
- Node.js 18+ (for `scripts/check-drift.mjs`)
- GitHub CLI (`gh`) authenticated via `gh auth login` (for Step 6 PR creation)
- **Custom API URLs (Optional):**
  - `FLAGSMITH_API_URL` (`--api-url`): Management API base URL **without** `/api/v1/` (e.g., `https://api.flagsmith.com`).
  - `FLAGSMITH_SDK_API_URL` (`--sdk-api-url`): SDK API base URL **without** `/api/v1/` used by `flagsmith eval` (e.g., `https://edge.api.flagsmith.com`).

## Strict Safety & Token Rules
1. **Token Efficiency (Mandatory):** Always pair `--json` with `--jq '<minimal filter>'` or use the bundled scripts in `scripts/`. Never dump raw, unfiltered Flagsmith REST/CLI responses into the context window.
2. **Human Approval Gate (Mandatory):** Never overwrite application code, update `public/flags.json` / `config/environment.json`, or run `gh pr create` without first presenting the Audit Impact Table and receiving explicit developer confirmation.
3. **Production Safety:** Never mutate live production flags (`flag enable` / `flag disable`) during an offline-shield audit. This skill strictly reads live flag state and hardens local offline fallback assets and code.

## Workflow

### Step 1: Minimal Live Flag Inventory (Low-Token)
Run the bundled audit script:
```bash
bash skills/flag-offline-shield/scripts/audit-flags.sh
```
Under the hood, this executes the official Flagsmith CLI with a strict `--jq` projection:
```bash
flagsmith flag list --json --jq '[.[] | {name: .feature, enabled, value}]'
```
Only `{name, enabled, value}` enters agent context.

### Step 2: Codebase Fallback & Offline Drift Scan
Run the bundled zero-dependency drift and fallback scanner:
```bash
node skills/flag-offline-shield/scripts/check-drift.mjs --src ./src --snapshot ./public/flags.json
```
*(Optional: pass `--live-file <path>` when testing against a fixture JSON file.)*

Inspect the compact JSON output for:
- **SDK Init Checks (`sdkInits`):** Whether `flagsmith.init()`, `<FlagsmithProvider>`, or `new Flagsmith()` configures `defaultFlags`, `serverState`, or `defaultFlagHandler` / `default_flag_handler`.
- **Unprotected Call Sites (`callSites`):** Any `hasFeature`, `getValue`, `useFlags`, or `isFeatureEnabled` call missing an inline fallback (`??`, `||`, `default`).
- **Snapshot Drift (`flags` / `drift`):** Flags categorized as `IN_SYNC`, `DRIFTED`, `MISSING_IN_SNAPSHOT`, or `STALE_IN_SNAPSHOT` compared to `public/flags.json`.

### Step 3: Pause for Human Approval (Mandatory Gate)
Present a concise **Audit Impact Table** to the developer:

| Flag Name | Live State | Offline Snapshot | Status | Unprotected Call Sites | Proposed Fix |
| :--- | :--- | :--- | :--- | :--- | :--- |

Also list any SDK initializations missing `defaultFlags` / `default_flag_handler`.

Then ask explicitly:
> **"Approve baking fresh offline defaults, patching missing fallbacks, running the outage resilience test, and opening a PR?"**

**STOP** and wait for explicit confirmation before modifying any file.

### Step 4: Bake Fresh Offline Defaults & Patch Fallbacks
After human approval:
1. Bake fresh frontend offline defaults into a temporary file, validate that it is valid JSON containing a `flags` object (because the `@flagsmith/cli` v2.0.0 npm wrapper may exit `0` on failure), and only then replace `public/flags.json`:
   ```bash
   flagsmith eval --js > public/flags.json.tmp
   node -e 'const d = JSON.parse(require("node:fs").readFileSync("public/flags.json.tmp","utf8")); if (!d || typeof d.flags !== "object" || Array.isArray(d.flags)) process.exit(1);' && mv public/flags.json.tmp public/flags.json
   ```
2. If the project uses server-side local evaluation, bake the environment document:
   ```bash
   flagsmith environment document > config/environment.json
   ```
3. Patch SDK initializations to pass `defaultFlags` (or `serverState`) hydrated from `public/flags.json`, and add safe inline fallbacks to any unprotected call sites.

### Step 5: Verify Outage Resilience
Run the project's outage test suite (tests live mock SDK positive control and unreachable endpoint `http://127.0.0.1:1/api/v1/`, configurable via `FLAGSMITH_OUTAGE_TEST_URL`):
```bash
npm test
```
Verify that the shielded client returns baked defaults from `public/flags.json` when the SDK endpoint is unreachable and live server values when reachable.

### Step 6: Open Human-Approved Pull Request
Create a dedicated branch, commit the offline snapshot and fallback patches, and open a PR with `gh pr create`:
```bash
git checkout -b chore/flag-offline-shield-sync
git add public/flags.json src/
git commit -m "chore(flags): sync offline defaults and harden fallback handlers"
gh pr create --title "chore(flags): sync offline defaults & harden Flagsmith fallbacks" --body "..."
```
Include in the PR description:
- Audit Impact & Drift Summary table
- Outage resilience test results (`npm test`, including live mock server control and unreachable `http://127.0.0.1:1/api/v1/`)
- Recorded CLI token efficiency metrics (Unfiltered vs. `--json --jq`)
