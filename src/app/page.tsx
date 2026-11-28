import fs from "node:fs";
import path from "node:path";
import { ControlRoom } from "@/components/ControlRoom";
import type { OfflineSnapshot, TokenBenchmarkData } from "@/lib/types";

export const dynamic = "force-dynamic";

function loadInitialSnapshot(): OfflineSnapshot {
  const filePath = path.join(process.cwd(), "public", "flags.json");
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as OfflineSnapshot;
  } catch {
    return { flags: {} };
  }
}

function loadInitialBenchmark(): TokenBenchmarkData | null {
  const filePath = path.join(process.cwd(), "docs", "token-benchmark.json");
  if (!fs.existsSync(filePath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      fs.readFileSync(filePath, "utf8")
    ) as TokenBenchmarkData;
    if (
      parsed &&
      parsed.status === "measured" &&
      parsed.cliFlagList &&
      parsed.skillPromptAndScriptOutputsTotal
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function getSnapshotSyncStatus(): {
  enabled: boolean;
  disabledReason: string | null;
} {
  if (process.env.NODE_ENV === "production") {
    return {
      enabled: false,
      disabledReason:
        "Snapshot sync is disabled in production. Run locally with ALLOW_LOCAL_SNAPSHOT_SYNC=true to bake public/flags.json.",
    };
  }
  if (process.env.ALLOW_LOCAL_SNAPSHOT_SYNC !== "true") {
    return {
      enabled: false,
      disabledReason:
        "Snapshot sync is disabled. Set ALLOW_LOCAL_SNAPSHOT_SYNC=true in .env.local to enable local writes.",
    };
  }
  return { enabled: true, disabledReason: null };
}

export default function HomePage() {
  const initialSnapshot = loadInitialSnapshot();
  const initialBenchmark = loadInitialBenchmark();
  const syncStatus = getSnapshotSyncStatus();

  return (
    <ControlRoom
      initialSnapshot={initialSnapshot}
      initialBenchmark={initialBenchmark}
      syncEnabled={syncStatus.enabled}
      syncDisabledReason={syncStatus.disabledReason}
    />
  );
}
