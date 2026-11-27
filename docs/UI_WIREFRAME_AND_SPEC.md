# UI Wireframe & Design Specification — Flag Offline Shield Control Room

## Design Direction
- **Style:** Clean, high-contrast Developer Control Room (inspired by Vercel / Linear / Flagsmith dark SaaS aesthetics).
- **Palette:**
  - Background: `#0B0F19` (deep slate)
  - Surface Cards: `#111827` with subtle `1px solid #1F2937` borders
  - Primary Accent (Shielded / Healthy): `#10B981` (emerald)
  - Warning (Drift Detected): `#F59E0B` (amber)
  - Danger (Outage / Vulnerable Crash): `#EF4444` (red)
  - Brand Accent (Flagsmith): `#6366F1` (indigo)

## Layout Sections (Single-Page Dashboard, Zero Clutter)

### 1. Top Control Bar
- Left: **Flag Offline Shield** logo + badge (`Track 02 & Track 04`).
- Center: Connection Status Pill (`FLAGSMITH API: ONLINE` in green OR `FLAGSMITH API: SIMULATED OUTAGE` in pulsing red).
- Right: Big interactive toggle switch: **"Simulate Flagsmith API Outage"** (genuinely switches SDK API URL to an unreachable endpoint to prove real behavior).

### 2. Split-Screen Live Comparison (Hero Section)
- **Left Card — Unprotected App (Before Shield):**
  - Renders a sample Checkout / Promo Feature component reading Flagsmith flags with NO `defaultFlags`.
  - When Outage toggle is ON -> displays an Error Boundary / broken state (`TypeError / Flag unavailable — Checkout Banner Crashed`).
- **Right Card — Shielded App (After `flag-offline-shield`):**
  - Renders the exact same component hydrated with `public/flags.json` via `defaultFlags` + local cache.
  - When Outage toggle is ON -> seamlessly displays an amber `"Serving Baked Offline Defaults"` pill and keeps the UI 100% functional with zero crash.

### 3. Live Drift Diff Viewer
- Compact table comparing **Live Flagsmith State** vs **Local `public/flags.json`**:
  - Columns: `Flag Name` | `Live State` | `Offline Snapshot` | `Status Badge (IN SYNC / DRIFTED / MISSING)`
- Button: **"Run Low-Token CLI Audit"** (calls local API route executing `check-drift.mjs`).

### 4. Human-in-the-Loop Approval Gate (Track 02 Showcase)
- Displays the Agent's proposed remediation plan:
  - List of unprotected call sites found (`file:line`).
  - Snapshot diff preview.
- Action buttons: **"Approve & Sync Snapshot"** (updates `public/flags.json` via CLI) and **"Preview `gh pr create` Command"**.

### 5. Token Efficiency Benchmark Card (Track 04 Showcase)
- Visual horizontal bar comparison loaded from `docs/token-benchmark.json`:
  - **Unfiltered JSON / MCP Payload:** exact token count
  - **Flag Offline Shield (`--json --jq`):** exact token count
  - Big highlight metric: **"% Tokens Saved"** + exact CLI command copied with 1 click.
