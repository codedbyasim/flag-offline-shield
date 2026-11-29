# Flag Offline Shield

A portable Flagsmith Agent Skill and Next.js 15 Control Room that audit JS/TS Flagsmith usage, sync `public/flags.json` with low-token CLI queries, verify outage failover, and open human-approved pull requests.

**Hackathon Track:** Track 04: Flagsmith Agent Skills (primary) · Track 02: AI Agents & Feature Flags (secondary)

**Demo video:** https://youtu.be/wbjN1iarHcc

---

## Control Room During Simulated Outage

![Control Room during simulated Flagsmith API outage](docs/images/control-room-outage.png)

---

## The Problem

1. **Silent outage crashes and empty flags:** Calling `flagsmith.init()` without non-empty `defaultFlags` or without rejection handling crashes or returns `null` during an outage (`flagsmith/isomorphic` rejects `init()` on network failure even when `defaultFlags` is provided).
2. **Stale snapshots and exit-0 CLI truncation:** Local `public/flags.json` files drift from live flags, and redirecting `flagsmith eval --js > public/flags.json` wipes snapshots when `@flagsmith/cli` v2.0.0 exits `0` on failure.
3. **Token waste in agent runs:** Raw `flagsmith flag list --json` output includes extra metadata fields instead of projecting only `{name, enabled, value}`.

---

## How It Works

The skill follows the workflow in [skills/flag-offline-shield/SKILL.md](skills/flag-offline-shield/SKILL.md) and stops at two human approval gates. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full system diagram and API data flow.

```mermaid
flowchart TD
    S1["1. Audit: check-drift.mjs"] --> S2["2. Impact Table"]
    S2 --> G1{"3. Human Gate #1: Approve?"}
    G1 -- "Rejected" --> Stop1(["Stop: nothing changed"])
    G1 -- "Approved" --> S4["4. Branch & 5. bake-snapshot.mjs"]
    S4 --> S6["6. Patch defaults, catch init & fallbacks"]
    S6 --> S7["7. verify-outage.mjs --smoke & check-drift.mjs --fail-on-findings"]
    S7 --> S8["8. Show git diff & results"]
    S8 --> G2{"9. Human Gate #2: Approve?"}
    G2 -- "Rejected" --> Stop2(["Stop: nothing committed or pushed"])
    G2 -- "Approved" --> S10["10. Commit, push & gh pr create"]
```

---

## Use the Skill in Your Own Repo

Copy the self-contained skill folder into your target repository:

```bash
mkdir -p /path/to/your-repo/.agents/skills
cp -r skills/flag-offline-shield /path/to/your-repo/.agents/skills/
```

**Requirements:**
- `@flagsmith/cli` v2+ (`npm install -g @flagsmith/cli`), authenticated (`flagsmith login` or `FLAGSMITH_API_KEY`), bound with `flagsmith init` (`flagsmith.json`)
- Node.js 18+, `typescript`, `flagsmith` v9+ (`flagsmith/isomorphic`)
- `git` and GitHub CLI `gh` (`gh auth login`)

**Example agent request:**
> Use `.agents/skills/flag-offline-shield` to audit `./src` against `./public/flags.json`, stop at the approval gates, bake updated defaults, patch missing fallbacks, and run `verify-outage.mjs --smoke "npm test"`.

### Try it on the sample app

Companion repo: https://github.com/codedbyasim/flag-offline-shield-sample-app  
It is deliberately left unpatched (stale `public/flags.json`, unprotected SDK usage), so `npm test` fails with exit 1 before the skill runs. Use the `live-demo-run` branch for a fresh run.

---

## What Happens During an Outage

```mermaid
sequenceDiagram
    participant App as App Code
    participant SDK as flagsmith/isomorphic
    participant API as Flagsmith SDK API
    participant Snap as public/flags.json

    Note over App,API: Path A — Without defaultFlags or rejection handler
    App->>SDK: init({ environmentID })
    SDK--xAPI: GET /api/v1/flags/ (ECONNREFUSED)
    SDK-->>App: Rejects init() promise (flags unavailable / crash)

    Note over App,Snap: Path B — Shielded with defaultFlags + try/catch
    Snap-->>App: Import snapshot.flags (relative path)
    App->>SDK: try { await init({ defaultFlags }) } catch {}
    SDK--xAPI: GET /api/v1/flags/ (ECONNREFUSED)
    Note over SDK: Rejects init() even with defaultFlags, catch keeps defaults active
    SDK-->>App: Caught rejection, source = DEFAULT_FLAGS
    App->>SDK: getValue("promo") ?? ""
    SDK-->>App: Baked snapshot value
```

---

## How Flagsmith Is Used

| CLI Command or SDK Feature | Where | Why |
| :--- | :--- | :--- |
| `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | [check-drift.mjs](skills/flag-offline-shield/scripts/check-drift.mjs), optional [audit-flags.sh](skills/flag-offline-shield/scripts/audit-flags.sh) | Fetches live flags in minimal JSON alongside AST scanning in one call; rejects empty or invalid stdout even if CLI v2.0.0 exits `0`. |
| `flagsmith eval --js` (with `--sdk-api-url` when set) | [bake-snapshot.mjs](skills/flag-offline-shield/scripts/bake-snapshot.mjs), [flagsmith-cli.ts](src/lib/flagsmith-cli.ts) | Evaluates JS client snapshot JSON, validates non-empty `flags`, and atomically writes `public/flags.json`. |
| `flagsmith/isomorphic` (`createFlagsmithInstance`, `defaultFlags`, `FlagSource`) | [verify-outage.mjs](skills/flag-offline-shield/scripts/verify-outage.mjs), [flagsmith-clients.ts](src/lib/flagsmith-clients.ts) | Tests live mock `SERVER` control vs. `ECONNREFUSED` (`NONE` vs. `DEFAULT_FLAGS`) and powers the Control Room side-by-side cards. |
| `Flagsmith/setup-cli@v1` | [flag-offline-shield.yml](.github/workflows/flag-offline-shield.yml) | Runs `--fail-on-findings` and `--smoke` checks in CI (warns visibly if `FLAGSMITH_API_KEY` is missing). |

---

## Safety

- **Two Human Approval Gates:** The skill stops before branching/editing (Gate #1) and after showing full `git diff` + verification results before commit/push/PR (Gate #2).
- **Read-only on live flags:** Never runs `flagsmith flag enable`, `disable`, `update`, or `delete`.
- **Validated atomic writes:** `bake-snapshot.mjs` and `src/lib/flagsmith-cli.ts` validate stdout JSON before renaming a temp file over `public/flags.json`, preventing `@flagsmith/cli` v2.0.0 exit-0 truncation.
- **`environment document` warning:** `flagsmith environment document` exports server-side segments and rules; the skill forbids committing it to public repos or `public/`.
- **Local-only Control Room write guard:** `POST /api/sync-snapshot` is disabled in production and requires `ALLOW_LOCAL_SNAPSHOT_SYNC=true`, same-origin headers, JSON `Content-Type`, and `{ approved: true }`.

---

## Local Setup and Verification Commands

```bash
git clone https://github.com/codedbyasim/flag-offline-shield.git
cd flag-offline-shield
npm install
cp .env.example .env.local
```

Configure `.env.local` with `NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY` and `FLAGSMITH_API_KEY` (or run `flagsmith login`). Optional URL vars: `FLAGSMITH_API_URL` (base URL without `/api/v1/`), `FLAGSMITH_SDK_API_URL` (without `/api/v1/`), `NEXT_PUBLIC_FLAGSMITH_API_URL` (with `/api/v1/`). Set `ALLOW_LOCAL_SNAPSHOT_SYNC=true` only if testing local UI snapshot sync.

```bash
# Full Vitest suite (66 tests across 8 test files)
npm test

# TypeScript check and ESLint
npm run typecheck
npm run lint

# Production Next.js build
npm run build

# Audit this repo's Control Room ./src (reports findings + intentional demo unprotected client)
npm run audit:flags

# Strict audit on the patched fixture (exits 0; exits 2 on any finding, 1 on tool error)
node skills/flag-offline-shield/scripts/check-drift.mjs --src ./fixtures/patched-app/src --snapshot ./public/flags.json --fail-on-findings

# Standalone outage verification + patched-app outage smoke test
node skills/flag-offline-shield/scripts/verify-outage.mjs --src ./fixtures/patched-app/src --snapshot ./public/flags.json --smoke "npx vitest run tests/patched-app-outage.test.ts"

# Re-measure real CLI + skill + script payload sizes into docs/token-benchmark.json
npm run benchmark:tokens

# Start the Control Room UI on http://localhost:3000
npm run dev
```

---

## Measured Payload and Token Numbers

Measured by `npm run benchmark:tokens` against the live 3-flag Flagsmith project ([docs/token-benchmark.json](docs/token-benchmark.json)).  
**Estimate disclaimer:** Token counts use `ceil(utf8Bytes / 4)` as a byte-length estimate, not an exact model tokenizer count. Totals include only `SKILL.md`, `references/`, and the 3 workflow script outputs (`check-drift.mjs`, `bake-snapshot.mjs`, `verify-outage.mjs`) — `scripts/audit-flags.sh` is optional and excluded from totals because `check-drift.mjs` already runs the same `flag list` query. Target-repo file reads, `git diff`, and chat prose are not included.

| Component | Measured Bytes | Est. Tokens (`ceil(bytes / 4)`) |
| :--- | :---: | :---: |
| Unfiltered `flagsmith flag list --json` (3 live flags) | `828` B | `~207` |
| Filtered `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | `184` B | `~46` (`77.8%` reduction) |
| `skills/flag-offline-shield/SKILL.md` | `5,971` B | `~1,493` |
| `scripts/check-drift.mjs` output | `1,076` B | `~269` |
| `scripts/bake-snapshot.mjs` output | `226` B | `~57` |
| `scripts/verify-outage.mjs` output | `756` B | `~189` |
| **`SKILL.md` + 3 Workflow Script Outputs Total** | **`8,029` B** | **`~2,008`** |
| `references/scanner-limitations.md` (on-demand) | `3,870` B | `~968` |
| `references/troubleshooting-and-rollback.md` (on-demand) | `2,546` B | `~637` |
| **`SKILL.md` + All References + 3 Workflow Scripts Total** | **`14,445` B** | **`~3,612`** |
| `scripts/audit-flags.sh` output *(optional, not in totals)* | `184` B | `~46` |

**Sample-app run:** the totals above are the repo benchmark (audit of the Control Room `./src`, outage check on the patched fixture, audit counted once). For the [sample app](https://github.com/codedbyasim/flag-offline-shield-sample-app), `SKILL.md` plus the audit, bake, verify and re-audit outputs come to about `~2,257` estimated tokens (`9,028` B). Script outputs were re-measured with test flag data; the bake figure is taken from the benchmark.

---

## Limitations

See [skills/flag-offline-shield/references/scanner-limitations.md](skills/flag-offline-shield/references/scanner-limitations.md) for the full list:
- **Snapshot imports must use a relative path** (e.g., `../public/flags.json`). `tsconfig` path aliases (e.g., `@/public/flags.json`) and runtime file reads (`readFileSync`) are reported as `unverified` and fail `verify-outage.mjs`.
- **Control Room shielded client:** The Control Room's own shielded client (`src/lib/flagsmith-clients.ts`) receives `defaultFlags` as a function parameter, so our scanner reports it as `unverified`.
- **Dynamic keys & unresolvable helpers:** Non-literal flag keys (`dynamic_flag_key`), opaque external helpers, untyped cross-file instances, and unresolvable parameters are reported as `unverified`.
- **Early-return null guards & outer-caller fallbacks:** Patterns like `if (v === null) return ...;` or fallback `??` applied in an outer caller are flagged; use inline `??` / `||` (or guard every use of `const v = client.getValue(...)` in the same function).
- **Smoke test responsibility:** `appRuntime: "passed"` only means the `--smoke` command exited `0`; when omitted, `appRuntime` is `"not_run"`.
- **Language scope:** AST scanner covers JS/TS files only (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`).

---

## AI Assistance Used & License

Developed with assistance from Google Antigravity (Gemini 4 Carbon and Gemini 4 Neon) for scaffolding, AST scanner hardening, test suites, UI components, and documentation. Tests, typecheck, lint, build, `check-drift.mjs`, `verify-outage.mjs --smoke`, and `npm run benchmark:tokens` were run locally; the audit script and token benchmark used a live Flagsmith project.

**License:** MIT — see [LICENSE](LICENSE).
