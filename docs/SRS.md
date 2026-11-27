# Software Requirements Specification (SRS)
## Project: Flag Offline Shield (`flag-offline-shield`)
**Hackathon:** [Toggle Wars: The Flagsmith Experimentation Hackathon](https://www.wemakedevs.org/hackathons/flagsmith) (Nov 26–29, 2026)  
**Target Tracks:**
- **Primary — Track 04: Flagsmith Agent Skills** ($500 Cash + Merge into Official Flagsmith Skills Repo)
- **Secondary — Track 02: AI Agents & Feature Flags** ($1,000 Cash)
- **Optional Bonus — Track 03: Build on Open Source Flagsmith** (Self-hosted Docker support via `FLAGSMITH_API_URL`)

---

## 1. Introduction & Problem Statement

### 1.1 Purpose
This SRS defines the functional, architectural, UI, CLI, and verification requirements for **Flag Offline Shield**, an end-to-end Agent Skill and interactive resilience control room built around the [Flagsmith CLI](https://docs.flagsmith.com/integrating-with-flagsmith/CLI) and [Flagsmith Defensive Coding](https://docs.flagsmith.com/best-practices/defensive-coding) best practices.

### 1.2 The Real-World Problem
Engineering teams rely on feature flags for safe rollouts, yet frequently forget to verify **failure modes**:
1. **Unprotected SDK calls:** Developers call `hasFeature()` or `getValue()` without `defaultFlags` or fallback handlers. If the Flagsmith API or user network drops, UI components render broken states or crash.
2. **Offline Snapshot Drift:** Teams that do bake `flags.json` or `environment.json` rarely keep them synchronized with live production flags, causing stale rollbacks during an outage.
3. **Token Bloat in AI Agents:** Naive AI agents fetch full unfiltered Flagsmith REST/MCP payloads, burning thousands of unnecessary tokens on metadata.

### 1.3 Solution Overview
**Flag Offline Shield** solves all three problems in one cohesive, production-ready system:
- **An Official-Standard Agent Skill (`skills/flag-offline-shield/SKILL.md`)** that chains `flagsmith` CLI (`--json --jq`), `git grep`, automated outage testing, and `gh pr create` with a mandatory **Human Approval Gate**.
- **An Interactive Next.js Control Room & Demo App** where judges and developers can visually toggle a real **"Simulate Flagsmith API Outage"** kill-switch, compare **Before (Crash) vs. After (Offline Shield)**, inspect live drift diffs, approve fixes, and view exact **Token Savings** metrics.

---

## 2. Hackathon Judging Alignment

| Judging Criterion | How Flag Offline Shield Scores Full Marks |
| :--- | :--- |
| **Use of Flagsmith (Core)** | Uses official `flagsmith` CLI (`flag list`, `eval --js`, `environment document`), JS/React SDK (`defaultFlags`, `cacheFlags`), and Defensive Coding architecture. |
| **Impact (Real Problem)** | Eliminates production outages caused by missing flag fallbacks and stale offline configs; mirrors Flagsmith's own internal `update-flagsmith-environment` pattern ([Flagsmith Developer Guides](https://docs.flagsmith.com/project-and-community/development)). |
| **Track 04: Completes Whole Job** | Runs full lifecycle: Audit -> Drift Check -> Human Approval -> Bake Defaults -> Patch Code -> Outage Test -> Open PR. |
| **Track 04: Token Efficiency** | Uses `--json --jq` filtering and compact JSON helper scripts, plus an automated Token Benchmark script comparing Unfiltered vs. Filtered token counts. |
| **Track 02: Human Approval & Output** | Pauses at a clear Impact Table (both in CLI/Agent chat and in the Web UI) before any file edit or PR creation. |
| **Demo Video Clarity** | Visual "Simulate Outage" toggle makes the Before/After impact instantly obvious in a 2–3 minute video. |

---

## 3. System Architecture

```text
+-------------------------------------------------------------------+
|                     Flag Offline Shield System                    |
+-------------------------------------------------------------------+
|                                                                   |
|  [1] Agent Skill Layer (Track 04)                                 |
|      skills/flag-offline-shield/                                  |
|       ├── SKILL.md (Full workflow + safety & jq rules)            |
|       └── scripts/                                                |
|            ├── audit-flags.sh  (flagsmith flag list --json --jq)  |
|            └── check-drift.mjs (AST/regex fallback + drift diff)  |
|                                                                   |
|  [2] Interactive Control Room & Demo App (Track 02 + Demo UI)     |
|      Next.js 15 (App Router) + TypeScript + Tailwind CSS          |
|       ├── Live Outage Simulator (routes SDK to dead endpoint)     |
|       ├── Split-Screen: Vulnerable App vs. Shielded App           |
|       ├── Live Drift Diff Viewer (Live vs. public/flags.json)     |
|       ├── Human Approval Gate Panel (Approve/Reject + PR Preview) |
|       └── Token Efficiency Benchmark Dashboard                    |
|                                                                   |
|  [3] CI/CD & Automation Layer                                     |
|      .github/workflows/flag-offline-shield.yml                    |
|       └── Scheduled / PR check using Flagsmith/setup-cli@v1       |
|                                                                   |
+-------------------------------------------------------------------+
```

---

## 4. Functional Requirements

### FR-1: Low-Token Flagsmith CLI Audit
- The skill MUST query Flagsmith using `flagsmith flag list --json --jq`.
- Output MUST be stripped down to `{name, enabled, value}` only.
- Must support both Flagsmith Cloud and self-hosted instances (`--api-url` / `FLAGSMITH_API_URL`).

### FR-2: Codebase Fallback Vulnerability Scanner
- Scans `src/` for Flagsmith SDK calls (`hasFeature`, `getValue`, `useFlags`, `isFeatureEnabled`).
- Flags call sites missing inline fallbacks and checks whether SDK initialization configures `defaultFlags` (client) or `default_flag_handler` (server).

### FR-3: Offline Snapshot Drift Detection
- Compares live Flagsmith flag states against `public/flags.json` (frontend) and/or `config/environment.json` (backend).
- Categorizes each flag as `IN_SYNC`, `DRIFTED`, or `MISSING_IN_SNAPSHOT`.

### FR-4: Mandatory Human Approval Gate
- Before modifying any file or opening a PR, the agent MUST display a structured Impact Table and pause for explicit user confirmation.
- The Web UI MUST include a matching **Human Approval Panel** displaying pending fixes with Approve/Reject actions.

### FR-5: Offline Snapshot Baking & Outage Resilience Test
- Generates fresh offline state via `flagsmith eval --js > public/flags.json` (and `flagsmith environment document` for server local evaluation).
- Runs an automated test suite with `FLAGSMITH_API_URL=http://127.0.0.1:1/api/v1/` proving the shielded app loads with zero crashes and serves baked defaults.

### FR-6: Automated Token Count Benchmark (Track 04 Requirement)
- A dedicated benchmark script (`scripts/benchmark-tokens.mjs`) compares:
  1. **Baseline:** Unfiltered `flagsmith flag list --json` output size (bytes & estimated LLM tokens).
  2. **Optimized:** `flag-offline-shield` filtered `--json --jq` output size (bytes & estimated LLM tokens).
- Exports results to `docs/token-benchmark.json` so both the Web UI and Demo Video display verified, reproducible numbers.

### FR-7: Automated GitHub PR Creation & CI Action
- Creates a branch (`chore/flag-offline-shield-sync`), commits updated snapshots/fallbacks, and opens a PR via `gh pr create`.
- Includes a ready-to-use GitHub Actions workflow using `Flagsmith/setup-cli@v1`.

---

## 5. Non-Functional Requirements
- **Performance:** Audit + drift scan must complete in under 5 seconds on a typical repo.
- **Security:** Never commit API keys or secrets; use `.env.local` and GitHub Secrets (`FLAGSMITH_API_KEY`).
- **Portability:** `skills/flag-offline-shield/` must be completely self-contained so it can be copied directly into the official Flagsmith skills repository.
- **Code Quality:** Strict TypeScript, zero lint errors, responsive dark/light-ready SaaS UI.

---

## 6. Strict 6-Phase Execution Plan (For Antigravity IDE)

Antigravity MUST execute these phases strictly one at a time, stopping for user approval after each phase:

1. **Phase 1 — Workspace, Flagsmith CLI & GitHub Skills Bootstrap:**
   - Verify Node.js, `git`, `gh`, and `flagsmith` CLI installation.
   - Use `github-skill-bootstrapper` to search and install 2–3 targeted community Agent Skills from GitHub (Next.js/Tailwind UI, TypeScript testing).
   - Initialize `flagsmith.json` and verify live Flagsmith connectivity.
2. **Phase 2 — Core Agent Skill & Low-Token Scripts:**
   - Finalize and test `skills/flag-offline-shield/SKILL.md`, `audit-flags.sh`, and `check-drift.mjs`.
   - Keep `.agents/skills/flag-offline-shield/` synchronized.
   - Create a real test fixture showing detected missing fallbacks and drift.
3. **Phase 3 — Production Demo App & Control Room Web UI:**
   - Scaffold Next.js 15 (App Router) + TypeScript + Tailwind CSS app.
   - Build all 5 UI modules defined in `docs/UI_WIREFRAME_AND_SPEC.md` (Outage Kill-Switch, Vulnerable vs. Shielded Split View, Drift Diff Viewer, Human Approval Gate, Token Benchmark Card).
   - Build Next.js API routes that run the real drift scanner and snapshot baker safely.
4. **Phase 4 — Outage Resilience Tests & Token Efficiency Benchmark:**
   - Write automated tests proving the vulnerable component fails on outage while the shielded component stays 100% functional using `public/flags.json`.
   - Build and run `scripts/benchmark-tokens.mjs` to record real token savings into `docs/token-benchmark.json`.
5. **Phase 5 — CI/CD GitHub Action & Safe PR Workflow:**
   - Add `.github/workflows/flag-offline-shield.yml` using `Flagsmith/setup-cli@v1`.
   - Verify end-to-end branch creation + `gh pr create` dry-run / live PR flow.
6. **Phase 6 — Production Polish, Deployment & Demo Prep:**
   - Run full `npm run build`, lint, and tests.
   - Polish root `README.md` with architecture diagram, token benchmark table, and installation instructions.
   - Generate final 2–3 minute demo video checklist.
