---
name: github-skill-bootstrapper
description: Discovers and installs verified community Agent Skills from GitHub (via npx skills add or curated repositories) into .agents/skills/ before starting development phases.
---
# GitHub Skill Bootstrapper

Use this skill during Phase 1 (and whenever a new phase requires specialized domain expertise such as Next.js UI design, TypeScript testing, or GitHub Actions).

## Rules
- Never install all skills blindly; install only 2-4 targeted skills that directly improve the current phase.
- Always inspect a downloaded `SKILL.md` before activating it to ensure it is safe and relevant.
- Record installed skills in `docs/PHASES_TRACKER.md`.

## Recommended Skill Sources
1. Unified Skills CLI (`skills.sh` / `npx skills`):
   - Search: `npx skills find nextjs` / `npx skills find tailwind` / `npx skills find testing`
   - Install to workspace: `npx skills add <owner/repo> --skill <skill-name>`
2. Curated Antigravity & Agent Skill Repositories on GitHub:
   - `rmyndharis/antigravity-skills` (Antigravity-native workflows, frontend design, QA)
   - `VoltAgent/awesome-agent-skills` (engineering-tested skills)
   - `sickn33/agentic-awesome-skills` (code review, CI/CD, security playbooks)

## Workflow
1. Identify the skill gaps for the current phase (e.g., Phase 3 needs Next.js App Router + Tailwind UI design; Phase 4 needs Vitest/Playwright testing; Phase 5 needs GitHub Actions CI).
2. Run `npx skills find <topic>` or query the curated GitHub repos above.
3. Ask the user to approve the 2-3 selected skills before installing.
4. Install them into `.agents/skills/` and verify each `SKILL.md` is readable.
5. Document the installed skills in `docs/PHASES_TRACKER.md`.
