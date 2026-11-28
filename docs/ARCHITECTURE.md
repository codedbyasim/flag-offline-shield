# Flag Offline Shield Architecture

Flag Offline Shield has two main parts plus a GitHub Actions workflow:

1. **Portable Agent Skill (`skills/flag-offline-shield/`)** — standalone scripts (`check-drift.mjs`, `bake-snapshot.mjs`, `verify-outage.mjs`, optional `audit-flags.sh`) that any coding agent can copy into `.agents/skills/flag-offline-shield/` and run against a JS/TS repo.
2. **Next.js 15 Control Room (`src/`)** — a live demo dashboard that runs unprotected and shielded `flagsmith/isomorphic` clients side by side in the browser and exposes server API routes for audit, benchmark, and local-only snapshot sync.
3. **CI Workflow (`.github/workflows/flag-offline-shield.yml`)** — runs `typecheck`, `lint`, `npm test`, `verify-outage.mjs --smoke`, and `check-drift.mjs --fail-on-findings` on `./fixtures/patched-app/src`.

## System Architecture

```mermaid
flowchart TD
    Agent["Coding agent + SKILL.md"] --> Scripts["Skill scripts<br/>check-drift, bake-snapshot, verify-outage"]
    Room["Control Room<br/>(Next.js 15)"] -->|"audit"| Scripts
    Room -->|"local sync"| CLI
    CI["GitHub Actions"] --> Scripts
    Scripts -->|"flag list, eval"| CLI["Flagsmith CLI"]
    CLI --> API["Flagsmith APIs<br/>Management and SDK"]
    Scripts -->|"scan"| Code["App source"]
    Scripts -->|"write and check"| Snap["public/flags.json"]
    Code -->|"defaultFlags"| Snap
    Code -->|"SDK at runtime"| API
    Agent -->|"after Gate 2"| PR["GitHub pull request"]
    CI -->|"manual dispatch"| PR
```

## Components

- **`skills/flag-offline-shield/scripts/check-drift.mjs`:** Runs `flagsmith flag list --json --jq '[.[] | {name: .feature, enabled, value}]'` (or `--live-file`), parses JS/TS files with the TypeScript compiler API, and outputs single-line compact JSON covering `drift`, `unprotectedInits`, `unprotectedCalls`, `uncoveredFlags`, `unknownFlags`, and `unverified`. Exits `2` on findings when `--fail-on-findings` is set and `1` on CLI/tool errors.
- **`skills/flag-offline-shield/scripts/bake-snapshot.mjs`:** Runs `flagsmith eval --js` (with `--sdk-api-url` if `FLAGSMITH_SDK_API_URL` is set), validates `{ api, flags }` with at least one flag, and writes `public/flags.json` via a temp file + rename so failed CLI runs cannot corrupt an existing snapshot.
- **`skills/flag-offline-shield/scripts/verify-outage.mjs`:** Runs the AST/coverage scan on `--src`, validates `--snapshot`, tests `flagsmith/isomorphic` against a local mock HTTP server (`SERVER` positive control) and `http://127.0.0.1:59999/api/v1/` (unprotected `NONE` vs. shielded `DEFAULT_FLAGS`), and optionally runs `--smoke "<command>"` with `FLAGSMITH_OUTAGE_URL` set.
- **`skills/flag-offline-shield/scripts/audit-flags.sh`:** Optional standalone bash wrapper for `flagsmith flag list --json --jq`; not called in the `SKILL.md` workflow because `check-drift.mjs` already runs that query.
- **Control Room (`src/app/`, `src/components/`, `src/lib/`):**
  - `src/lib/flagsmith-clients.ts` initializes both an intentionally unprotected client and a shielded client in the browser against either live Flagsmith or `http://127.0.0.1:59999/api/v1/`.
  - `src/app/api/audit/route.ts` spawns `check-drift.mjs` on `./src` in live or fixture mode.
  - `src/app/api/sync-snapshot/route.ts` is disabled in production and requires `ALLOW_LOCAL_SNAPSHOT_SYNC=true` plus same-origin JSON `{ approved: true }`; in live mode it runs `runFlagsmithEvalJs` (`src/lib/flagsmith-cli.ts`) and writes `public/flags.json` atomically.
  - `src/app/page.tsx` and `src/app/api/benchmark/route.ts` serve measured payload metrics from `docs/token-benchmark.json`.

## Data Flow

1. **Audit:** `check-drift.mjs` fetches live `{name, enabled, value}` via `@flagsmith/cli`, reads `public/flags.json`, scans `--src`, and emits compact findings.
2. **Bake (after Human Approval Gate #1):** `bake-snapshot.mjs` fetches `flagsmith eval --js`, validates the JSON, and atomically updates `public/flags.json`.
3. **Patch & Verify:** Code imports `../public/flags.json` with a relative path, passes non-empty `defaultFlags` inside `try/catch` (or `.catch()`), and guards value reads with `??` / `||`. `verify-outage.mjs --smoke` verifies both static safety and the app's own outage test (`sdkAndStaticCheck` + `appRuntime`).
4. **PR (after Human Approval Gate #2):** Changes are committed, pushed, and opened as a GitHub PR via `gh pr create`.
