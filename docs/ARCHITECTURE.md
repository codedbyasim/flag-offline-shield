# Flag Offline Shield Architecture

Flag Offline Shield has two main parts plus a GitHub Actions workflow:

1. **Portable Agent Skill (`skills/flag-offline-shield/`)** — standalone scripts (`check-drift.mjs`, `bake-snapshot.mjs`, `verify-outage.mjs`, optional `audit-flags.sh`) that any coding agent can copy into `.agents/skills/flag-offline-shield/` and run against a JS/TS repo.
2. **Next.js 15 Control Room (`src/`)** — a live demo dashboard that runs unprotected and shielded `flagsmith/isomorphic` clients side by side in the browser and exposes server API routes for audit, benchmark, and local-only snapshot sync.
3. **CI Workflow (`.github/workflows/flag-offline-shield.yml`)** — runs `typecheck`, `lint`, `npm test`, `verify-outage.mjs --smoke`, and `check-drift.mjs --fail-on-findings` on `./fixtures/patched-app/src`.

## System Architecture

```mermaid
flowchart LR
    subgraph Skill["Portable Skill (skills/flag-offline-shield)"]
        Agent["Coding Agent"]
        CD["check-drift.mjs"]
        BS["bake-snapshot.mjs"]
        VO["verify-outage.mjs"]
        GH["gh pr create"]
    end

    subgraph Target["Target JS/TS Repo"]
        Src["src/ (Flagsmith SDK code)"]
        Snap["public/flags.json"]
        Smoke["App outage smoke command"]
    end

    subgraph Flagsmith["Flagsmith Platform & CLI"]
        CLI["@flagsmith/cli"]
        MgmtAPI["Flagsmith Management API"]
        SdkAPI["Flagsmith SDK API"]
    end

    subgraph ControlRoom["Control Room (Next.js 15)"]
        UI["Browser UI (flagsmith/isomorphic)"]
        ApiAudit["GET /api/audit"]
        ApiSync["POST /api/sync-snapshot (local dev only)"]
        ApiBench["GET /api/benchmark & SSR page.tsx"]
        BenchJson["docs/token-benchmark.json"]
    end

    subgraph CI["CI & GitHub"]
        GHA["GitHub Actions (Flagsmith/setup-cli@v1)"]
        PR["GitHub Pull Request"]
    end

    Agent --> CD
    Agent --> BS
    Agent --> VO
    Agent --> GH

    CD -->|"flag list --json --jq"| CLI
    CD -->|"AST scan"| Src
    CD -->|"compare snapshot"| Snap

    BS -->|"eval --js"| CLI
    BS -->|"atomic write"| Snap

    VO -->|"AST & coverage scan"| Src
    VO -->|"read defaults"| Snap
    VO -->|"--smoke"| Smoke
    Smoke --> Src

    CLI -->|"Management API"| MgmtAPI
    CLI -->|"SDK API"| SdkAPI
    Src -->|"runtime init / flags"| SdkAPI
    Src -->|"relative import defaultFlags"| Snap

    UI -->|"live or 127.0.0.1:59999"| SdkAPI
    UI -->|"defaultFlags"| Snap
    UI --> ApiAudit
    UI --> ApiSync
    UI --> ApiBench
    ApiAudit --> CD
    ApiSync -->|"flagsmith eval --js"| CLI
    ApiSync -->|"atomic write"| Snap
    ApiBench --> BenchJson

    GHA -->|"--fail-on-findings"| CD
    GHA -->|"--smoke"| VO
    GHA -->|"workflow_dispatch"| BS
    GHA -->|"open PR"| PR
    GH --> PR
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
