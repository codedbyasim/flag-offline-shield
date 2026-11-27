# Flag Offline Shield

> **Toggle Wars: Flagsmith Experimentation Hackathon**  
> **Primary — Track 04:** Flagsmith Agent Skills · **Secondary — Track 02:** AI Agents & Feature Flags

**Flag Offline Shield** is an official-standard **Flagsmith Agent Skill** paired with a live **Next.js 15 Resilience Control Room**. It audits codebases for unprotected Flagsmith SDK calls, detects drift against local offline snapshots using low-token `--json --jq` CLI queries (**94.8% fewer LLM tokens**), enforces a mandatory **Human Approval Gate**, bakes fresh offline defaults (`public/flags.json`), verifies zero-crash outage resilience against an unreachable API (`http://127.0.0.1:1/api/v1/`), and automates human-approved GitHub PRs.

---

## Architecture

```text
+-------------------------------------------------------------------+
|                     Flag Offline Shield System                    |
+-------------------------------------------------------------------+
|                                                                   |
|  [1] Official-Standard Agent Skill (Track 04)                     |
|      skills/flag-offline-shield/                                  |
|       ├── SKILL.md           (6-step workflow + safety & jq rules)|
|       └── scripts/                                                |
|            ├── audit-flags.sh   (flagsmith flag list --json --jq) |
|            └── check-drift.mjs  (SDK init + fallback + drift scan)|
|                                                                   |
|  [2] Interactive Control Room & Demo App (Track 02 + Demo UI)     |
|      Next.js 15 (App Router) + TypeScript + Tailwind CSS v4       |
|       ├── Top Control Bar: Real "Simulate API Outage" Kill-Switch |
|       ├── Split-Screen Hero: Unprotected Crash vs. Shielded App   |
|       ├── Live Drift Diff Viewer (/api/audit -> check-drift.mjs)  |
|       ├── Human Approval Gate (/api/sync-snapshot, {approved:true})|
|       └── Token Efficiency Benchmark Card (/api/benchmark)        |
|                                                                   |
|  [3] Automated Tests, Benchmark & CI/CD                           |
|       ├── tests/outage-resilience.test.ts (Vitest, dead endpoint) |
|       ├── scripts/benchmark-tokens.mjs    (-> token-benchmark.json)|
|       ├── scripts/open-shield-pr.mjs      (dry-run / --approve PR)|
|       └── .github/workflows/flag-offline-shield.yml               |
|                                                                   |
+-------------------------------------------------------------------+
```

---

## Verified Token Efficiency Benchmark (Track 04)

Measured by `npm run benchmark:tokens` ([scripts/benchmark-tokens.mjs](scripts/benchmark-tokens.mjs) → [docs/token-benchmark.json](docs/token-benchmark.json)):

| Approach | Command | Payload Size | Est. LLM Tokens | Reduction |
| :--- | :--- | :---: | :---: | :---: |
| **Baseline (Unfiltered)** | `flagsmith flag list --json` | `13,006` bytes | `3,252` tokens | — |
| **Flag Offline Shield** | `flagsmith flag list --json --jq '[.[] \| {name: .feature, enabled, value}]'` | `673` bytes | `169` tokens | **94.8% saved** |

---

## Quickstart

### 1. Prerequisites
- Node.js 20+ (tested on Node `v22.14.0`)
- Official Flagsmith CLI v2+:
  ```bash
  npm install -g @flagsmith/cli
  ```
- Optional for PR creation: [GitHub CLI (`gh`)](https://cli.github.com/)

### 2. Configure Environment & Flagsmith CLI
```bash
cp .env.example .env.local
# Add your NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY, FLAGSMITH_ENVIRONMENT_KEY, and FLAGSMITH_API_KEY
# Optional custom CLI URLs (base URLs WITHOUT /api/v1/):
# FLAGSMITH_API_URL=https://api.flagsmith.com
# FLAGSMITH_SDK_API_URL=https://edge.api.flagsmith.com
# Optional custom JS SDK endpoint (REQUIRES /api/v1/):
# NEXT_PUBLIC_FLAGSMITH_API_URL=https://edge.api.flagsmith.com/api/v1/

npm install
flagsmith init
```

### 3. Run the Control Room Web UI
```bash
npm run dev
# Open http://localhost:3000
```
Toggle **"Simulate Flagsmith API Outage"** in the top control bar to watch the **Unprotected App** authentically crash inside its Error Boundary while the **Shielded App** seamlessly serves baked offline defaults from `public/flags.json`.

### 4. Run CLI Audit, Outage Tests, Token Benchmark & PR Dry-Run
```bash
# Low-token drift & fallback audit
npm run audit:flags

# Automated outage resilience suite (forces unreachable Flagsmith endpoint)
FLAGSMITH_API_URL=http://127.0.0.1:1/api/v1/ npm test

# Re-run Token Efficiency Benchmark -> docs/token-benchmark.json
npm run benchmark:tokens

# Safe human-gated PR preview (zero git mutations until --approve)
npm run pr:dry-run

# Production build & quality gates
npm run typecheck && npm run lint && npm run build
```

---

## Using the Standalone Agent Skill (Track 04 Portability)

`skills/flag-offline-shield/` is 100% self-contained and ready to drop into any repository or the official Flagsmith skills repo:

```text
skills/flag-offline-shield/
├── SKILL.md
└── scripts/
    ├── audit-flags.sh
    └── check-drift.mjs
```

---

## Deployment (Vercel)

1. Push this repository to GitHub.
2. Import into Vercel and configure environment variables:
   - `NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY`
   - `FLAGSMITH_ENVIRONMENT_KEY`
   - `FLAGSMITH_API_KEY`
   - *(Optional)* `FLAGSMITH_API_URL` (base URL without `/api/v1/`) and `FLAGSMITH_SDK_API_URL` (base URL without `/api/v1/`)
3. Add `FLAGSMITH_API_KEY` to GitHub Repository Secrets to enable live CI drift checks in `.github/workflows/flag-offline-shield.yml`.

---

## Community Skills Used During Development
- `wshobson/agents@nextjs-app-router-patterns` (Next.js 15 App Router & API Route architecture)
- `wshobson/agents@tailwind-design-system` (Tailwind CSS v4 dark SaaS design system)
- `antfu/skills@vitest` (Vitest TypeScript outage resilience testing)
