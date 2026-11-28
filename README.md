# Flag Offline Shield

> **Toggle Wars: Flagsmith Experimentation Hackathon**  
> **Primary — Track 04:** Flagsmith Agent Skills · **Secondary — Track 02:** AI Agents & Feature Flags

**Flag Offline Shield** pairs a portable Flagsmith Agent Skill ([skills/flag-offline-shield/](skills/flag-offline-shield/SKILL.md)) with a Next.js 15 Control Room demo app. It audits JS/TS codebases using the TypeScript compiler API for unprotected Flagsmith SDK usage and snapshot coverage gaps, checks snapshot drift against live Flagsmith flags in one `--json --jq` call, enforces two human approval gates, bakes validated offline defaults (`public/flags.json`), checks SDK outage failover using `flagsmith/isomorphic` (optionally paired with `--smoke`), and opens a GitHub PR via `gh`.

---

## The Problem

1. **Unprotected Flagsmith SDK initialization and value reads:** Calling `flagsmith.init()` or `createFlagsmithInstance().init()` without non-empty `defaultFlags`/`state` or rejection handling (`flagsmith/isomorphic` rejects `init()` on network failure even with `defaultFlags`), or calling `getValue()` without a fallback, crashes or leaves flag values `null` during an outage.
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

# Strict CI-mode drift & AST audit on the patched fixture (exits 2 on any finding, 1 on tool error)
node skills/flag-offline-shield/scripts/check-drift.mjs --src ./fixtures/patched-app/src --snapshot ./public/flags.json --fail-on-findings

# Full Vitest suite (66 tests across 8 test files)
npm test

# Standalone outage check + app outage smoke test against a patched source directory (exits 0)
node skills/flag-offline-shield/scripts/verify-outage.mjs --src ./fixtures/patched-app/src --snapshot ./public/flags.json --smoke "npx vitest run tests/patched-app-outage.test.ts"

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
| **Single-Call Audit** (`scripts/check-drift.mjs`; optional `scripts/audit-flags.sh`) | `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | Runs live CLI projection and TypeScript AST scan in one call, outputting single-line compact JSON (`drift`, `unprotectedInits` with `missing_defaults`/`empty_defaults`/`missing_rejection_handler`, `unprotectedCalls`, `uncoveredFlags`, `unknownFlags`, `unverified`). Exits `2` on findings with `--fail-on-findings` and `1` on tool/CLI errors (guarding against `@flagsmith/cli` v2.0.0 exit-0 failures). |
| **Snapshot Baking** (`scripts/bake-snapshot.mjs`, `/api/sync-snapshot`) | `flagsmith eval --js` (with `--sdk-api-url` when `FLAGSMITH_SDK_API_URL` is set) | Validates `{ api, flags }` JSON and writes atomically so failed CLI calls never overwrite `public/flags.json`. |
| **SDK Runtime & Outage Check** (`src/lib/flagsmith-clients.ts`, `scripts/verify-outage.mjs`) | `flagsmith/isomorphic` (`createFlagsmithInstance`, `defaultFlags`, `FlagSource`) | Uses `fetch` in Node and browsers; verifies 0 unprotected inits/calls, 0 uncovered flags, and 0 `unverified` items in `--src`, tests local mock HTTP `SERVER` control and `DEFAULT_FLAGS` failover against `http://127.0.0.1:59999/api/v1/`, and optionally runs `--smoke "<command>"` with `FLAGSMITH_OUTAGE_URL` set (reporting `sdkAndStaticCheck` and `appRuntime: "passed" \| "failed" \| "not_run"`; `notCovered` is behind `--verbose`). |
| **Portable Agent Skill** ([skills/flag-offline-shield/](skills/flag-offline-shield/SKILL.md)) | `SKILL.md` (5,971 B) + `references/` + scripts + `LICENSE` | Tested across adversarial cases and an isolated temp repo ([tests/adversarial.test.ts](tests/adversarial.test.ts), [tests/skill-portability.test.ts](tests/skill-portability.test.ts)); companion sample app repo: https://github.com/codedbyasim/flag-offline-shield-sample-app. |
| **CI Workflow** ([.github/workflows/flag-offline-shield.yml](.github/workflows/flag-offline-shield.yml)) | `Flagsmith/setup-cli@v1` | Runs typecheck, lint, `npm test`, `verify-outage.mjs --smoke "npx vitest run tests/patched-app-outage.test.ts"`, and `check-drift.mjs --fail-on-findings` on `./fixtures/patched-app/src` (emitting a warning if `FLAGSMITH_API_KEY` is missing). |

---

## Real Measured Payload & Estimated Token Numbers

Measured by `npm run benchmark:tokens` against the live 3-flag Flagsmith project ([docs/token-benchmark.json](docs/token-benchmark.json)).  
**Estimation note:** Token numbers use `ceil(utf8Bytes / 4)` as a byte-length estimate, not an exact model tokenizer count. Totals below include **only** `SKILL.md`, `references/`, and the 3 workflow script outputs (`check-drift.mjs`, `bake-snapshot.mjs`, `verify-outage.mjs`) — `scripts/audit-flags.sh` is optional and excluded from totals because `check-drift.mjs` already runs the same `flag list` query. Totals do **not** include target-repo source reads, `git diff`, or interactive chat prose.

| Component | Measured Bytes | Est. Tokens (`bytes/4` estimate) |
| :--- | :---: | :---: |
| Unfiltered `flagsmith flag list --json` (3 live flags) | `828` B | `~207` |
| Filtered `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | `184` B | `~46` (`77.8%` byte reduction) |
| `skills/flag-offline-shield/SKILL.md` | `5,971` B | `~1,493` |
| `scripts/check-drift.mjs` output (compact single-line JSON, problem rows only) | `1,076` B | `~269` |
| `scripts/bake-snapshot.mjs` output (compact single-line JSON) | `226` B | `~57` |
| `scripts/verify-outage.mjs` output (compact single-line JSON) | `756` B | `~189` |
| **`SKILL.md` + 3 Workflow Script Outputs Total** | **`8,029` B** | **`~2,008`** |
| `references/scanner-limitations.md` (on-demand) | `3,870` B | `~968` |
| `references/troubleshooting-and-rollback.md` (on-demand) | `2,546` B | `~637` |
| **`SKILL.md` + All References + 3 Workflow Scripts Total** | **`14,445` B** | **`~3,612`** |
| `scripts/audit-flags.sh` output *(optional, not in totals)* | `184` B | `~46` |

---

## Limitations

See [skills/flag-offline-shield/references/scanner-limitations.md](skills/flag-offline-shield/references/scanner-limitations.md) for the complete list:
- **Snapshot imports (`check-drift.mjs`):** Always import the snapshot with a **relative path** (e.g., `../public/flags.json`). `tsconfig` path aliases (e.g., `@/public/flags.json`) and runtime file reads (`readFileSync`) are reported as `unverified` and fail verification.
- **Control Room shielded client:** The Control Room's own shielded client (`src/lib/flagsmith-clients.ts`) receives `defaultFlags` as a function parameter, so our scanner reports it as `unverified`.
- **AST scanner (`scripts/check-drift.mjs`)** flags non-literal dynamic flag keys (`dynamic_flag_key`), opaque external helpers, untyped (`any`) cross-file SDK instances, and unresolvable parameters under `unverified`; does not accept outer-caller fallbacks or early-return null guards (`if (v === null) return ...;` — use `??`); supports JS/TS only; and checks presence/coverage rather than semantic correctness of fallback values.
- **Outage check (`scripts/verify-outage.mjs`)** only reports `appRuntime: "passed"` when `--smoke "<command>"` exits `0` (`appRuntime: "not_run"` when omitted); the target repo's smoke test itself must exercise `--src` against `FLAGSMITH_OUTAGE_URL`.
- **External dependencies when copying `skills/flag-offline-shield/`:** requires `@flagsmith/cli` v2+, Node.js 18+, `typescript`, `flagsmith` v9+ (`flagsmith/isomorphic`), `git`, and `gh`.
- **Server-side `flagsmith environment document`:** contains server-side rules/segments and must **never** be committed to a public repository.
- **`POST /api/sync-snapshot`:** disabled unless `ALLOW_LOCAL_SNAPSHOT_SYNC=true` in non-production local dev; rejects cross-origin and non-JSON requests; fixture mode is read-only.

---

## AI Assistance Used

Developed with assistance from Google Antigravity / Gemini for scaffolding, AST scanner implementation, test suites, UI refactoring, and documentation. All CLI calls, Vitest runs, Next.js builds, benchmarks, and GitHub workflows were executed and verified directly against real binaries and live Flagsmith endpoints.

## License

MIT — see [LICENSE](LICENSE).
