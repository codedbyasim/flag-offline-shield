import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import type { TokenBenchmarkData } from "@/lib/types";

export const dynamic = "force-dynamic";

const CLI_CMD = `flagsmith flag list --json --jq '[.[] | {name: .feature.name, enabled: .enabled, value: .feature_state_value}]'`;

export async function GET() {
  const benchmarkPath = path.join(
    process.cwd(),
    "docs",
    "token-benchmark.json"
  );

  if (fs.existsSync(benchmarkPath)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(benchmarkPath, "utf8")
      ) as TokenBenchmarkData;
      return NextResponse.json(
        { ...parsed, status: "verified" as const },
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch {
      // Fall through to pending preview
    }
  }

  const pending: TokenBenchmarkData = {
    status: "pending",
    generatedAt: null,
    flagCount: 10,
    unfilteredBytes: 14800,
    filteredBytes: 740,
    unfilteredTokens: 3700,
    filteredTokens: 185,
    savingsPercent: 95.0,
    cliCommand: CLI_CMD,
  };

  return NextResponse.json(pending, {
    headers: { "Cache-Control": "no-store" },
  });
}
