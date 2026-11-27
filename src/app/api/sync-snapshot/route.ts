import { NextRequest, NextResponse } from "next/server";
import { execFileSync, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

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
        api:
          process.env.FLAGSMITH_API_URL ||
          "https://edge.api.flagsmith.com/api/v1/",
        environmentID:
          process.env.NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY ||
          "Tzr9T82NVBStFsWXsDjo3k",
        flags: baked,
      };
      fs.writeFileSync(
        snapshotPath,
        JSON.stringify(snapshotObj, null, 2) + "\n",
        "utf8"
      );

      return NextResponse.json({
        ok: true,
        mode: "fixture",
        syncedAt: new Date().toISOString(),
        flagCount: Object.keys(baked).length,
        snapshotPath: "public/flags.json",
        command: "flagsmith eval --js > public/flags.json",
      });
    }

    // Live Flagsmith CLI bake (`flagsmith eval --js`)
    const env = { ...process.env };
    let raw: string;
    if (process.platform === "win32") {
      const apiFlag = env.FLAGSMITH_API_URL
        ? ` --api-url "${env.FLAGSMITH_API_URL}"`
        : "";
      raw = execSync(`flagsmith eval --js${apiFlag}`, {
        cwd: rootDir,
        encoding: "utf8",
        env,
        timeout: 15000,
      });
    } else {
      const extraArgs = env.FLAGSMITH_API_URL
        ? ["--api-url", env.FLAGSMITH_API_URL]
        : [];
      raw = execFileSync("flagsmith", ["eval", "--js", ...extraArgs], {
        cwd: rootDir,
        encoding: "utf8",
        env,
        timeout: 15000,
      });
    }

    const parsed = JSON.parse(raw) as {
      flags?: Record<string, unknown>;
    };
    fs.writeFileSync(
      snapshotPath,
      JSON.stringify(parsed, null, 2) + "\n",
      "utf8"
    );

    return NextResponse.json({
      ok: true,
      mode: "live",
      syncedAt: new Date().toISOString(),
      flagCount: parsed.flags ? Object.keys(parsed.flags).length : 0,
      snapshotPath: "public/flags.json",
      command: "flagsmith eval --js > public/flags.json",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to bake offline snapshot";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
