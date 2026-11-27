# Rule 02: Flagsmith CLI Token Efficiency & Safety

- Always prefer the `flagsmith` CLI over raw REST curls or verbose MCP dumps.
- Always pair `--json` with `--jq '<minimal filter>'` so only required fields (`name`, `enabled`, `value`) enter the context window.
- Reference docs: https://docs.flagsmith.com/integrating-with-flagsmith/CLI
- Before running any mutating command (`flagsmith flag enable`, `flagsmith flag disable`, file writes, or `gh pr create`), present a structured Impact Table and wait for explicit user approval.
