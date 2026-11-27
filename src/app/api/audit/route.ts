import { NextRequest, NextResponse } from "next/server";
import { execFileSync } from "node:child_process";
import path from "node:path";
import type { AuditReport } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("mode") ?? "live";
  const rootDir = process.cwd();
  const scriptPath = path.join(
    rootDir,
    "skills",
    "flag-offline-shield",
    "scripts",
    "check-drift.mjs"
  );

  const scriptArgs =
    mode === "fixture"
      ? [
          scriptPath,
          "--src",
          path.join(rootDir, "src"),
          "--snapshot",
          path.join(rootDir, "public", "flags.json"),
          "--live-file",
          path.join(rootDir, "fixtures", "sample-app", "live-flags.fixture.json"),
        ]
      : [
          scriptPath,
          "--src",
          path.join(rootDir, "src"),
          "--snapshot",
          path.join(rootDir, "public", "flags.json"),
        ];

  try {
    const stdout = execFileSync(process.execPath, scriptArgs, {
      cwd: rootDir,
      encoding: "utf8",
      timeout: 15000,
    });
    const report = JSON.parse(stdout) as AuditReport;
    report.auditedAt = new Date().toISOString();

    return NextResponse.json(report, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    const execErr = err as { stderr?: string | Buffer; message?: string };
    const stderr = execErr?.stderr ? String(execErr.stderr).trim() : "";
    const message =
      stderr ||
      (err instanceof Error ? err.message : "Failed to run drift audit script");
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
