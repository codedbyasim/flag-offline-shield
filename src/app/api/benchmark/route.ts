import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import type { TokenBenchmarkData } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const benchmarkPath = path.join(
    process.cwd(),
    "docs",
    "token-benchmark.json"
  );

  if (!fs.existsSync(benchmarkPath)) {
    return NextResponse.json(
      {
        error:
          "No measured benchmark found at docs/token-benchmark.json. Run `npm run benchmark:tokens` against live Flagsmith CLI.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const parsed = JSON.parse(
      fs.readFileSync(benchmarkPath, "utf8")
    ) as TokenBenchmarkData;

    if (
      !parsed ||
      parsed.status !== "measured" ||
      !parsed.cliFlagList ||
      !parsed.skillPromptAndScriptOutputsTotal
    ) {
      return NextResponse.json(
        {
          error:
            "docs/token-benchmark.json is missing required measured fields. Re-run `npm run benchmark:tokens`.",
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(parsed, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: `Failed to parse docs/token-benchmark.json: ${
          err instanceof Error ? err.message : String(err)
        }`,
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
