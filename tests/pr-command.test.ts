import { describe, expect, it } from "vitest";
import { buildSnapshotSyncPrCommand } from "@/lib/pr-command";

describe("buildSnapshotSyncPrCommand", () => {
  it("builds a safe snapshot-only PR command using bake-snapshot.mjs and git push before gh pr create", () => {
    const cmd = buildSnapshotSyncPrCommand({ liveFlags: 3, drifted: 2 });

    expect(cmd).toContain("bake-snapshot.mjs");
    expect(cmd).toContain(
      "node skills/flag-offline-shield/scripts/bake-snapshot.mjs --out ./public/flags.json"
    );
    expect(cmd).not.toContain("eval --js");
    expect(cmd).not.toContain("git add public/flags.json src/");
    expect(cmd).toContain("git add public/flags.json");
    expect(cmd).toContain("git push -u origin HEAD");
    expect(cmd).toContain("gh pr create");
    expect(cmd.indexOf("git push -u origin HEAD")).toBeLessThan(
      cmd.indexOf("gh pr create")
    );
    expect(cmd).not.toMatch(/harden/i);
    expect(cmd).not.toMatch(/resolved/i);
    expect(cmd).toContain("Synced 3 live flags");
    expect(cmd).toContain("2 snapshot drift item(s)");
  });
});
