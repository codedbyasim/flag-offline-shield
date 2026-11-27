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

function getExpectedOrigin(request: NextRequest): string | null {
  const host = request.headers.get("host");
  if (host) {
    const proto =
      request.headers.get("x-forwarded-proto") ||
      request.nextUrl.protocol.replace(/:$/, "") ||
      "http";
    return `${proto}://${host}`.toLowerCase();
  }
  return request.nextUrl.origin ? request.nextUrl.origin.toLowerCase() : null;
}

function checkSameOrigin(request: NextRequest): string | null {
  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return `Cross-site request rejected (Sec-Fetch-Site: ${secFetchSite}).`;
  }

  const expectedOrigin = getExpectedOrigin(request);
  const originHeader = request.headers.get("origin");
  if (originHeader) {
    try {
      const parsedOrigin = new URL(originHeader).origin.toLowerCase();
      if (!expectedOrigin || parsedOrigin !== expectedOrigin) {
        return `Cross-origin request rejected (Origin: ${originHeader}).`;
      }
    } catch {
      return `Invalid Origin header rejected (${originHeader}).`;
    }
  } else {
    const refererHeader = request.headers.get("referer");
    if (refererHeader) {
      try {
        const parsedReferer = new URL(refererHeader).origin.toLowerCase();
        if (!expectedOrigin || parsedReferer !== expectedOrigin) {
          return `Cross-origin Referer rejected (${refererHeader}).`;
        }
      } catch {
        return `Invalid Referer header rejected (${refererHeader}).`;
      }
    }
  }

  return null;
}

export async function POST(request: NextRequest) {
  // 1. Disabled unless explicit local-dev env var is set (never allowed in production)
  if (
    process.env.NODE_ENV === "production" ||
    process.env.ALLOW_LOCAL_SNAPSHOT_SYNC !== "true"
  ) {
    return NextResponse.json(
      {
        error:
          "Snapshot sync API is disabled. Set ALLOW_LOCAL_SNAPSHOT_SYNC=true in local development (.env.local) to enable it.",
      },
      { status: 403 }
    );
  }

  // 2. Reject cross-origin requests
  const originError = checkSameOrigin(request);
  if (originError) {
    return NextResponse.json({ error: originError }, { status: 403 });
  }

  // 3. Reject non-JSON requests
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json\b/i.test(contentType.trim())) {
    return NextResponse.json(
      { error: "Content-Type must be application/json." },
      { status: 415 }
    );
  }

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

  // 4. Mandatory Human-in-the-Loop Gate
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
    // 5. Fixture mode is strictly read-only — NEVER writes public/flags.json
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

      const previewFlags: Record<
        string,
        { enabled: boolean; value: unknown }
      > = {};
      fixtureFlags.forEach((f) => {
        previewFlags[f.name] = {
          enabled: Boolean(f.enabled),
          value: f.value ?? null,
        };
      });

      const previewSnapshot = {
        api: resolveSdkApiEndpoint(process.env),
        flags: previewFlags,
      };

      return NextResponse.json({
        ok: true,
        mode: "fixture",
        wroteFile: false,
        syncedAt: new Date().toISOString(),
        flagCount: Object.keys(previewFlags).length,
        snapshotPath: "public/flags.json",
        message:
          "Fixture mode is read-only and never writes public/flags.json. Switch to Live CLI mode to bake real Flagsmith defaults.",
        previewSnapshot,
      });
    }

    // Live Flagsmith CLI bake (`flagsmith eval --js` with --sdk-api-url when configured)
    const parsed = runFlagsmithEvalJs({ cwd: rootDir, env: { ...process.env } });
    writeSnapshotAtomically(snapshotPath, parsed);

    return NextResponse.json({
      ok: true,
      mode: "live",
      wroteFile: true,
      syncedAt: new Date().toISOString(),
      flagCount: Object.keys(parsed.flags).length,
      snapshotPath: "public/flags.json",
      command: "node skills/flag-offline-shield/scripts/bake-snapshot.mjs --out ./public/flags.json",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to bake offline snapshot";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
