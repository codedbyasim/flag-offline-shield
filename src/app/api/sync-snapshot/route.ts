import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import {
  runFlagsmithEvalJs,
  writeSnapshotAtomically,
} from "@/lib/flagsmith-cli";

export const dynamic = "force-dynamic";

function resolveSdkApiEndpoint(env: NodeJS.ProcessEnv): string {
  if (env.NEXT_PUBLIC_FLAGSMITH_API_URL) {
    return env.NEXT_PUBLIC_FLAGSMITH_API_URL;
  }
  if (env.FLAGSMITH_SDK_API_URL) {
    return `${env.FLAGSMITH_SDK_API_URL.replace(/\/+$/, "")}/api/v1/`;
  }
  return "https://edge.api.flagsmith.com/api/v1/";
}

export async function POST(request: NextRequest) {
  let body: { approved?: boolean; mode?: "live" | "fixture" };
  try {
    body = (await request.json()) as {
      approved?: boolean;
      mode?: "live" | "fixture";
    };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  // Mandatory Human-in-the-Loop Gate
  if (body.approved !== true) {
    return NextResponse.json(
      {
        error:
          "Human approval required. Set { approved: true } after reviewing the Impact Table.",
      },
      { status: 400 }
    );
  }

  const rootDir = process.cwd();
  const snapshotPath = path.join(rootDir, "public", "flags.json");
  const mode = body.mode ?? "live";

  try {
    if (mode === "fixture") {
      const fixturePath = path.join(
        rootDir,
        "fixtures",
        "sample-app",
        "live-flags.fixture.json"
      );
      const fixtureFlags = JSON.parse(
        fs.readFileSync(fixturePath, "utf8")
      ) as Array<{ name: string; enabled: boolean; value: unknown }>;

      if (!Array.isArray(fixtureFlags)) {
        throw new Error("Fixture file does not contain a JSON array.");
      }

      const baked: Record<
        string,
        { id: number; enabled: boolean; value: unknown }
      > = {};
      fixtureFlags.forEach((f, idx) => {
        baked[f.name] = {
          id: 2000 + idx,
          enabled: Boolean(f.enabled),
          value: f.value ?? null,
        };
      });

      const snapshotObj = {
        api: resolveSdkApiEndpoint(process.env),
        environmentID:
          process.env.NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY ||
          "Tzr9T82NVBStFsWXsDjo3k",
        flags: baked,
      };
      writeSnapshotAtomically(snapshotPath, snapshotObj);

      return NextResponse.json({
        ok: true,
        mode: "fixture",
        syncedAt: new Date().toISOString(),
        flagCount: Object.keys(baked).length,
        snapshotPath: "public/flags.json",
        command: "flagsmith eval --js > public/flags.json",
      });
    }

    // Live Flagsmith CLI bake (`flagsmith eval --js`, uses --sdk-api-url when FLAGSMITH_SDK_API_URL is set)
    const parsed = runFlagsmithEvalJs({ cwd: rootDir, env: { ...process.env } });
    writeSnapshotAtomically(snapshotPath, parsed);

    return NextResponse.json({
      ok: true,
      mode: "live",
      syncedAt: new Date().toISOString(),
      flagCount: Object.keys(parsed.flags).length,
      snapshotPath: "public/flags.json",
      command: "flagsmith eval --js > public/flags.json",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to bake offline snapshot";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
