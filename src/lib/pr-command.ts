export interface SnapshotPrCommandOptions {
  liveFlags?: number;
  drifted?: number;
}

export function buildSnapshotSyncPrCommand(
  options: SnapshotPrCommandOptions = {}
): string {
  const liveFlags = options.liveFlags ?? 0;
  const drifted = options.drifted ?? 0;
  return [
    "git checkout -b chore/flag-offline-shield-sync",
    "node skills/flag-offline-shield/scripts/bake-snapshot.mjs --out ./public/flags.json",
    "git add public/flags.json",
    'git commit -m "chore(flags): sync Flagsmith offline defaults snapshot"',
    "git push -u origin HEAD",
    `gh pr create --title "chore(flags): sync Flagsmith offline defaults snapshot" --body "Synced ${liveFlags} live flags into public/flags.json (${drifted} snapshot drift item(s) detected before sync)."`,
  ].join(" && \\\n  ");
}
