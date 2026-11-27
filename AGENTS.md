# AGENTS.md — Master Instructions for Flag Offline Shield

You are building **Flag Offline Shield**, a production-ready entry for the **Toggle Wars: Flagsmith Experimentation Hackathon** (Track 04: Flagsmith Agent Skills & Track 02: AI Agents and Feature Flags).

## Non-Negotiable Operating Rules
1. **STRICT PHASED EXECUTION (NO BIG-BANG CODING):**
   - Read `docs/SRS.md` and `docs/PHASES_TRACKER.md` before writing any code.
   - Execute **ONLY ONE PHASE AT A TIME** (Phase 1 -> Phase 2 -> Phase 3 -> Phase 4 -> Phase 5 -> Phase 6).
   - At the end of each phase, run all verification checks for that phase, update `docs/PHASES_TRACKER.md`, summarize what was built and verified, and **STOP and ask the user for approval** before starting the next phase.
2. **DOWNLOAD & USE COMMUNITY GITHUB SKILLS FIRST:**
   - Before building UI, tests, or CI pipelines, activate `.agents/skills/github-skill-bootstrapper/SKILL.md` to search and install relevant verified Agent Skills from GitHub (`npx skills add ...`) into `.agents/skills/` so you follow industry best practices.
   - Always list which GitHub skills were installed and used in each phase.
3. **TOKEN EFFICIENCY (TRACK 04 JUDGING CRITERION):**
   - Every Flagsmith CLI invocation MUST use `--json` combined with `--jq` filtering (or the helper scripts in `skills/flag-offline-shield/scripts/`).
   - Never dump unfiltered Flagsmith API payloads into agent context.
   - Log and benchmark token usage (Unfiltered vs. Filtered) during Phase 4.
4. **HUMAN-IN-THE-LOOP SAFETY (TRACK 02 & TRACK 04):**
   - Never toggle production flags, overwrite repository code, or open a GitHub PR without presenting a clear impact summary and getting explicit human confirmation.
5. **PRODUCTION-READY QUALITY:**
   - Use TypeScript (strict mode), Next.js App Router, Tailwind CSS, clean error boundaries, and real automated tests.
   - Keep `skills/flag-offline-shield/` and `.agents/skills/flag-offline-shield/` strictly synchronized.
