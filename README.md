# Flag Offline Shield

> **Toggle Wars: Flagsmith Experimentation Hackathon**  
> **Primary — Track 04:** Flagsmith Agent Skills · **Secondary — Track 02:** AI Agents & Feature Flags

**Flag Offline Shield** pairs a portable Flagsmith Agent Skill ([skills/flag-offline-shield/](skills/flag-offline-shield/SKILL.md)) with a Next.js 15 Control Room demo app. It audits JS/TS codebases using the TypeScript compiler API for unprotected Flagsmith SDK usage, checks snapshot drift against live Flagsmith flags with `--json --jq`, enforces two human approval gates, bakes validated offline defaults (`public/flags.json`), checks SDK outage failover using `flagsmith/isomorphic`, and opens a GitHub PR via `gh`.

---

## The Problem

1. **Unprotected Flagsmith SDK initialization and value reads:** Calling `flagsmith.init()` or `createFlagsmithInstance().init()` without `defaultFlags`/`state` (or `<FlagsmithProvider>` without `serverState`/`options.defaultFlags`), or calling `getValue()` without a fallback, leaves flag values `null` when the Flagsmith API or network drops.
2. **Offline snapshot drift & unsafe CLI redirects:** Local `public/flags.json` snapshots go stale, and directly redirecting `flagsmith eval --js > public/flags.json` truncates snapshots when `@flagsmith/cli` v2.0.0's npm wrapper exits `0` on failure.
3. **Unfiltered CLI output in coding agents:** Dumping raw `flagsmith flag list --json` output sends extra metadata fields into agent context instead of projecting only `{name, enabled, value}`.

---

## Local Setup

### Prerequisites
- **Node.js 18+** (tested on Node `v22.14.0`)
- **Flagsmith CLI v2+:** `npm install -g @flagsmith/cli`
- **GitHub CLI (`gh`):** required only for PR creation (`gh auth login`)

### Install & Configure
```bash
git clone https://github.com/codedbyasim/flag-offline-shield.git
cd flag-offline-shield
npm install
cp .env.example .env.local
```

Configure `.env.local`:
- `NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY` — client-side environment key
- `FLAGSMITH_API_KEY` — management API key (or run `flagsmith login`)
- Optional URL overrides:
  - `FLAGSMITH_API_URL` — Management API base URL **without** `/api/v1/` (default: `https://api.flagsmith.com`)
  - `FLAGSMITH_SDK_API_URL` — SDK API base URL **without** `/api/v1/` for `flagsmith eval` (default: `https://edge.api.flagsmith.com`)
  - `NEXT_PUBLIC_FLAGSMITH_API_URL` — JS SDK `api` endpoint **with** `/api/v1/` (default: `https://edge.api.flagsmith.com/api/v1/`)
- Optional local UI write opt-in: `ALLOW_LOCAL_SNAPSHOT_SYNC=true` (required to enable `POST /api/sync-snapshot` in local development; always disabled in production)

If targeting your own Flagsmith project, run `flagsmith init` to update `flagsmith.json`.

### Run Checks & Control Room UI
```bash
# Compact TypeScript AST & live Flagsmith drift audit
npm run audit:flags

# Full Vitest suite (37 tests across 6 test files)
npm test

# Standalone outage check against a patched source directory (exits 0)
node skills/flag-offline-shield/scripts/verify-outage.mjs --src ./fixtures/patched-app/src --snapshot ./public/flags.json

# Standalone outage check against this repo's ./src (intentionally exits 1 because src/lib/flagsmith-clients.ts includes an unprotected demo client)
node skills/flag-offline-shield/scripts/verify-outage.mjs --src ./src --snapshot ./public/flags.json

# Re-measure real CLI + skill doc + script output bytes into docs/token-benchmark.json
npm run benchmark:tokens

# Start the Control Room UI on http://localhost:3000
npm run dev
```

---

## How Flagsmith Is Used

| Surface | Flagsmith Feature Used | What It Does |
| :--- | :--- | :--- |
| **CLI Audit** (`scripts/audit-flags.sh`, `scripts/check-drift.mjs`) | `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | Projects `{name, enabled, value}` only; fails non-zero on empty, non-JSON, or non-array stdout (guarding against `@flagsmith/cli` v2.0.0 exit-0 failures). |
| **Snapshot Baking** (`scripts/bake-snapshot.mjs`, `/api/sync-snapshot`) | `flagsmith eval --js` (with `--sdk-api-url` when `FLAGSMITH_SDK_API_URL` is set) | Validates `{ api, flags }` JSON and writes atomically so failed CLI calls never overwrite `public/flags.json`. |
| **SDK Runtime & Outage Check** (`src/lib/flagsmith-clients.ts`, `scripts/verify-outage.mjs`) | `flagsmith/isomorphic` (`createFlagsmithInstance`, `defaultFlags`, `FlagSource`) | Uses `fetch` in Node and browsers; verifies local mock HTTP `SERVER` positive control and `DEFAULT_FLAGS` failover against `http://127.0.0.1:59999/api/v1/`, fails if `--src` has `0` SDK inits or any init lacking offline defaults/rejection handling (`try/catch` or `.catch()`). `hasFeature()` always returns a `boolean` (`false` when absent; `{ fallback: true }` opts into fail-open). |
| **Portable Agent Skill** ([skills/flag-offline-shield/](skills/flag-offline-shield/SKILL.md)) | `SKILL.md` (5,687 B) + `references/` + 4 scripts + `LICENSE` | Tested in an isolated temp repo ([tests/skill-portability.test.ts](tests/skill-portability.test.ts)); companion sample app repo: https://github.com/codedbyasim/flag-offline-shield-sample-app. |
| **CI Workflow** ([.github/workflows/flag-offline-shield.yml](.github/workflows/flag-offline-shield.yml)) | `Flagsmith/setup-cli@v1` | Runs typecheck, lint, `npm test`, `verify-outage.mjs`, and `check-drift.mjs`. |

---

## Real Measured Payload & Estimated Token Numbers

Measured by `npm run benchmark:tokens` against the live 3-flag Flagsmith project ([docs/token-benchmark.json](docs/token-benchmark.json)).  
**Estimation note:** Token numbers use `ceil(utf8Bytes / 4)` as a byte-length estimate, not an exact model tokenizer count. Totals below measure **only** `SKILL.md`, `references/`, and the 4 script outputs — they do **not** include target-repo source reads, `git diff`, or interactive chat prose.

| Component | Measured Bytes | Est. Tokens (`bytes/4` estimate) |
| :--- | :---: | :---: |
| Unfiltered `flagsmith flag list --json` (3 live flags) | `828` B | `~207` |
| Filtered `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | `184` B | `~46` (`77.8%` byte reduction) |
| `skills/flag-offline-shield/SKILL.md` | `5,687` B | `~1,422` |
| `scripts/audit-flags.sh` output | `184` B | `~46` |
| `scripts/check-drift.mjs` output (compact schema, problem rows only) | `1,005` B | `~252` |
| `scripts/bake-snapshot.mjs` output | `265` B | `~67` |
| `scripts/verify-outage.mjs` output | `1,168` B | `~292` |
| **`SKILL.md` + 4 Script Outputs Total** | **`8,309` B** | **`~2,078`** |
| `references/scanner-limitations.md` (on-demand) | `2,642` B | `~661` |
| `references/troubleshooting-and-rollback.md` (on-demand) | `2,546` B | `~637` |
| **`SKILL.md` + All References + 4 Script Outputs** | **`13,497` B** | **`~3,375`** |

---

## Limitations

See [skills/flag-offline-shield/references/scanner-limitations.md](skills/flag-offline-shield/references/scanner-limitations.md) for the complete list:
- **AST scanner (`scripts/check-drift.mjs`)** does not detect dynamic runtime flag keys (`flagName: null`), untyped (`any`) cross-file SDK instances, fallbacks applied in outer callers, cross-file init config objects, fire-and-forget `init()` calls or promises tracked across variable assignments, non-JS/TS SDKs, or semantic correctness of fallback values.
- **Outage check (`scripts/verify-outage.mjs`)** inspects `--src` for unprotected SDK inits and tests `flagsmith/isomorphic` against a local mock server and dead endpoint, but does **not** execute the target app's own runtime functions or React render tree (pair with an app-level smoke test).
- **External dependencies when copying `skills/flag-offline-shield/`:** requires `@flagsmith/cli` v2+, Node.js 18+, `typescript`, `flagsmith` v9+ (`flagsmith/isomorphic`), `git`, and `gh`.
- **Server-side `flagsmith environment document`:** contains server-side rules/segments and must **never** be committed to a public repository.
- **`POST /api/sync-snapshot`:** disabled unless `ALLOW_LOCAL_SNAPSHOT_SYNC=true` in non-production local dev; rejects cross-origin and non-JSON requests; fixture mode is read-only.

---

## AI Assistance Used

Developed with assistance from Google Antigravity / Gemini for scaffolding, AST scanner implementation, test suites, UI refactoring, and documentation. All CLI calls, Vitest runs, Next.js builds, benchmarks, and GitHub workflows were executed and verified directly against real binaries and live Flagsmith endpoints.

## License

MIT — see [LICENSE](LICENSE).
