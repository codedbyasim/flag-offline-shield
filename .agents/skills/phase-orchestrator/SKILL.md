---
name: phase-orchestrator
description: Enforces step-by-step execution of the 6 project phases defined in docs/SRS.md and docs/PHASES_TRACKER.md, ensuring verification and human sign-off between every phase.
---
# Phase Orchestrator

## Workflow
1. Read `docs/PHASES_TRACKER.md` to confirm which phase is active (`IN PROGRESS` or next `PENDING`).
2. Read the corresponding phase requirements in `docs/SRS.md` (and `docs/UI_WIREFRAME_AND_SPEC.md` if working on Phase 3).
3. Check if any community GitHub skills should be installed first via `github-skill-bootstrapper`.
4. Implement ONLY the files and tasks for the active phase.
5. Run the phase's verification gate (CLI check, unit tests, typecheck, build, or outage simulation).
6. Update `docs/PHASES_TRACKER.md` with checkmarks, commands run, and any token counts recorded.
7. Report results concisely and **STOP** to ask for user approval before advancing to the next phase.
