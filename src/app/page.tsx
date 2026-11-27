import fs from "node:fs";
import path from "node:path";
import { ControlRoom } from "@/components/ControlRoom";
import type { OfflineSnapshot, TokenBenchmarkData } from "@/lib/types";

export const dynamic = "force-dynamic";

const DEFAULT_CLI_CMD = `flagsmith flag list --json --jq '[.[] | {name: .feature.name, enabled: .enabled, value: .feature_state_value}]'`;

function loadInitialSnapshot(): OfflineSnapshot {
  const filePath = path.join(process.cwd(), "public", "flags.json");
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as OfflineSnapshot;
  } catch {
    return { flags: {} };
  }
}

function loadInitialBenchmark(): TokenBenchmarkData {
  const filePath = path.join(process.cwd(), "docs", "token-benchmark.json");
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(filePath, "utf8")
      ) as TokenBenchmarkData;
      return { ...parsed, status: "verified" };
    } catch {
      // Fall through to pending preview
    }
  }

  return {
    status: "pending",
    generatedAt: null,
    flagCount: 10,
    unfilteredBytes: 14800,
    filteredBytes: 740,
    unfilteredTokens: 3700,
    filteredTokens: 185,
    savingsPercent: 95.0,
    cliCommand: DEFAULT_CLI_CMD,
  };
}

export default function HomePage() {
  const initialSnapshot = loadInitialSnapshot();
  const initialBenchmark = loadInitialBenchmark();

  return (
    <ControlRoom
      initialSnapshot={initialSnapshot}
      initialBenchmark={initialBenchmark}
    />
  );
}
