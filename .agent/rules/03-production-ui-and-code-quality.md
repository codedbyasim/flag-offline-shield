# Rule 03: Production UI & Code Quality

- Use Next.js (App Router) + TypeScript (strict) + Tailwind CSS + Lucide icons.
- Follow `docs/UI_WIREFRAME_AND_SPEC.md` for all UI sections, colors, and interactive states.
- No hardcoded fake outage states where real SDK behavior is expected: the "Simulate Flagsmith API Outage" toggle must genuinely route the Flagsmith SDK to an unreachable endpoint / offline mode so the crash vs. graceful fallback is 100% authentic.
- Zero TypeScript errors, zero ESLint errors, and passing tests before closing any phase.
