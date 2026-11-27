# Rule 01: Strict Phased Execution

- You MUST NEVER attempt to build the entire project in a single pass.
- Check `docs/PHASES_TRACKER.md` at the start of every task.
- Only implement the deliverables belonging to the currently active phase.
- After finishing a phase:
  1. Run build/lint/test commands to verify the phase works cleanly.
  2. Mark completed items in `docs/PHASES_TRACKER.md`.
  3. Present a concise summary of created/updated files and verification results.
  4. **STOP** and ask the user: "Phase X is verified. Ready to proceed to Phase X+1?"
