# Flag Offline Shield

> **Toggle Wars: Flagsmith Experimentation Hackathon**  
> **Primary — Track 04:** Flagsmith Agent Skills · **Secondary — Track 02:** AI Agents & Feature Flags

**Flag Offline Shield** is a portable Flagsmith Agent Skill (`skills/flag-offline-shield/`) paired with a Next.js 15 Control Room demo app. It audits JS/TS codebases with the TypeScript compiler API for unprotected Flagsmith SDK usage, checks snapshot drift against live Flagsmith flags using low-token `--json --jq` CLI queries, enforces two human approval gates, bakes validated offline defaults (`public/flags.json`), verifies real outage failover using `flagsmith/isomorphic`, and opens a GitHub PR.

---

## The Problem

Feature flags make rollouts safer, but teams frequently miss three failure modes:
1. **Unprotected SDK initialization and reads:** Calling `flagsmith.init()` or `createFlagsmithInstance().init()` without `defaultFlags` / `state` (or `<FlagsmithProvider>` without `serverState` / `options.defaultFlags`) leaves flags empty if the Flagsmith API or client network drops.
2. **Offline snapshot drift & unsafe baking:** Local `public/flags.json` snapshots go stale, and naive `flagsmith eval --js > public/flags.json` redirects can truncate snapshots when `@flagsmith/cli` v2.0.0's npm wrapper exits `0` on failure.
3. **Unnecessary context bloat in coding agents:** Dumping raw Flagsmith JSON responses or duplicating full flag arrays into agent context wastes context tokens on metadata the agent does not need.

---

## 3-Minute Setup

### 1. Prerequisites
- **Node.js 18+** (tested on Node `v22.14.0`)
- **Flagsmith CLI v2+:** `npm install -g @flagsmith/cli`
- **GitHub CLI (`gh`):** optional, needed only for PR creation (`gh auth login`)

### 2. Configure & Run Locally
```bash
git clone https://github.com/codedbyasim/flag-offline-shield.git
cd flag-offline-shield
npm install
cp .env.example .env.local
```

Edit `.env.local` with your Flagsmith keys:
- `NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY` — client-side environment key
- `FLAGSMITH_API_KEY` — management API key (or run `flagsmith login`)
- Optional URL overrides (note the exact suffix rules):
  - `FLAGSMITH_API_URL` — Management API base URL **without** `/api/v1/` (default: `https://api.flagsmith.com`)
  - `FLAGSMITH_SDK_API_URL` — SDK API base URL **without** `/api/v1/` for `flagsmith eval` (default: `https://edge.api.flagsmith.com`)
  - `NEXT_PUBLIC_FLAGSMITH_API_URL` — JS SDK `api` endpoint **with** `/api/v1/` (default: `https://edge.api.flagsmith.com/api/v1/`)
- Optional local UI write opt-in: `ALLOW_LOCAL_SNAPSHOT_SYNC=true` (required to enable `POST /api/sync-snapshot` in local dev; always disabled in production)

Bind your Flagsmith project (if using your own project instead of the repo's `flagsmith.json`):
```bash
flagsmith init
```

Run the audit, tests, benchmark, and Control Room UI:
```bash
# Compact TypeScript AST & live Flagsmith drift audit
npm run audit:flags

# Full Vitest suite (live mock SDK positive control, real dead-endpoint outage, AST scanner, CLI exit-0 guards, sync API safety)
npm test

# Standalone portable outage verification script (no Vitest required)
node skills/flag-offline-shield/scripts/verify-outage.mjs --snapshot ./public/flags.json

# Re-measure real CLI + skill script payload bytes into docs/token-benchmark.json
npm run benchmark:tokens

# Start the interactive Control Room UI on http://localhost:3000
npm run dev
```

---

## How Flagsmith Is Used

| Surface | Flagsmith Feature Used | Purpose |
| :--- | :--- | :--- |
| **CLI Audit** (`scripts/audit-flags.sh`, `scripts/check-drift.mjs`) | `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | Fetches only `{name, enabled, value}` with strict non-empty JSON array validation to catch `@flagsmith/cli` v2.0.0 exit-0 errors. |
| **Snapshot Baking** (`scripts/bake-snapshot.mjs`, `/api/sync-snapshot`) | `flagsmith eval --js` (with `--sdk-api-url` when `FLAGSMITH_SDK_API_URL` is set) | Evaluates environment flags into `{ api, flags }`, validates output, and writes atomically so failures never corrupt `public/flags.json`. |
| **SDK Runtime & Outage Verification** (`src/lib/flagsmith-clients.ts`, `scripts/verify-outage.mjs`) | `flagsmith/isomorphic` (`createFlagsmithInstance`, `defaultFlags`, `FlagSource`) | Uses real `fetch` in both Node and browsers; verifies `SERVER` positive control against a local mock HTTP server and `DEFAULT_FLAGS` failover against `http://127.0.0.1:1/api/v1/`. |
| **Portable Agent Skill** (`skills/flag-offline-shield/`) | `SKILL.md` + 4 bundled scripts (`audit-flags.sh`, `check-drift.mjs`, `bake-snapshot.mjs`, `verify-outage.mjs`) + `LICENSE` | Can be copied into any JS/TS repo's skills directory; requires Node 18+, `@flagsmith/cli`, `typescript`, `flagsmith` v9+, `git`, and `gh`. |
| **CI Workflow** (`.github/workflows/flag-offline-shield.yml`) | `Flagsmith/setup-cli@v1` | Runs typecheck, lint, Vitest, `verify-outage.mjs`, and `check-drift.mjs` on push/PR/schedule, plus human-gated `workflow_dispatch` PR creation. |

### Real End-to-End Skill Proof on a Second Repository
The portable `skills/flag-offline-shield/` folder was copied into a separate standalone TypeScript repository with real stale flags and unprotected Flagsmith calls and run end-to-end against live Flagsmith project `56861` (`Development`):
- **Second Sample App:** https://github.com/codedbyasim/flag-offline-shield-sample-app
- **Resulting Pull Request:** https://github.com/codedbyasim/flag-offline-shield-sample-app/pull/1
- **Verbatim Transcript:** [docs/E2E_SKILL_RUN_TRANSCRIPT.md](docs/E2E_SKILL_RUN_TRANSCRIPT.md)

---

## Real Measured Payload & Estimated Token Numbers

Measured directly against the live 3-flag Flagsmith project by `npm run benchmark:tokens` ([docs/token-benchmark.json](docs/token-benchmark.json)).  
**Estimation note:** Token numbers below are `ceil(utf8Bytes / 4)` heuristic estimates, not exact model tokenizer counts.

| Component | Measured Bytes | Est. Tokens (`bytes/4` estimate) |
| :--- | :---: | :---: |
| Unfiltered `flagsmith flag list --json` (3 live flags) | `828` B | `~207` |
| Filtered `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | `184` B | `~46` (`77.8%` byte reduction) |
| `skills/flag-offline-shield/SKILL.md` | `12,673` B | `~3,169` |
| `scripts/audit-flags.sh` output | `184` B | `~46` |
| `scripts/check-drift.mjs` output (compact schema, problem rows only) | `1,488` B | `~372` |
| `scripts/bake-snapshot.mjs` output | `265` B | `~67` |
| `scripts/verify-outage.mjs` output | `566` B | `~142` |
| **Full Demo Run Total** (`SKILL.md` + all 4 script outputs) | **`15,176` B** | **`~3,794`** |

---

## Limitations

- **AST Scanner (`scripts/check-drift.mjs`) does not detect:**
  - Dynamic flag names computed at runtime (`flagsmith.getValue(varName)` is reported with `flagName: null`).
  - Flagsmith instances passed across files through untyped (`any`) parameters, DI containers, or multi-hop re-exports beyond direct exported instances/types.
  - Fallbacks applied indirectly in an outer caller of a wrapper function.
  - Init config objects imported from another file (only inline object literals and same-file `const` object literals are inspected).
  - Non-JS/TS Flagsmith SDKs (Python, Go, Java, Ruby, etc.).
  - Semantic correctness of chosen fallback values for domain logic.
- **Portable skill external dependencies:** Copying `skills/flag-offline-shield/` into another repo requires `@flagsmith/cli` v2+, Node.js 18+, `typescript` (for AST parsing), `flagsmith` v9+ with `flagsmith/isomorphic` (for `verify-outage.mjs`), `git`, and `gh` (for PR creation).
- **Server-side `flagsmith environment document`:** Contains server-side environment data (segments, rules, server-only features) and must **never** be committed to a public repository.
- **Token estimation:** `ceil(utf8Bytes / 4)` is a byte-based approximation rather than an exact BPE/SentencePiece count.
- **Local snapshot write route:** `POST /api/sync-snapshot` is disabled unless `ALLOW_LOCAL_SNAPSHOT_SYNC=true` in local development, rejects cross-origin and non-JSON requests, and fixture mode is strictly read-only.

---

## AI Assistance Used

This project was developed with assistance from an AI coding agent (Google Antigravity / Gemini) for initial scaffolding, rewriting the TypeScript AST scanner, hardening CLI exit-0 handling, refactoring the outage tests and Control Room UI, and drafting documentation. All CLI commands, Vitest runs, Next.js builds, live Flagsmith benchmarks, companion sample-app E2E runs, and GitHub PRs were executed and verified directly against real binaries and live Flagsmith endpoints.
