import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/sync-snapshot/route";

const SNAPSHOT_PATH = path.join(process.cwd(), "public", "flags.json");

function makeRequest(
  body: string,
  headers: Record<string, string> = {}
): NextRequest {
  return new NextRequest("http://localhost:3000/api/sync-snapshot", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "content-type": "application/json",
      ...headers,
    },
    body,
  });
}

describe("POST /api/sync-snapshot safety guards", () => {
  const originalAllow = process.env.ALLOW_LOCAL_SNAPSHOT_SYNC;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalAllow === undefined) {
      delete process.env.ALLOW_LOCAL_SNAPSHOT_SYNC;
    } else {
      process.env.ALLOW_LOCAL_SNAPSHOT_SYNC = originalAllow;
    }
    (process.env as Record<string, string | undefined>).NODE_ENV =
      originalNodeEnv;
  });

  it("returns 403 when ALLOW_LOCAL_SNAPSHOT_SYNC is not explicitly set to true", async () => {
    delete process.env.ALLOW_LOCAL_SNAPSHOT_SYNC;
    const res = await POST(makeRequest(JSON.stringify({ approved: true })));
    expect(res.status).toBe(403);
  });

  it("returns 403 in production even if ALLOW_LOCAL_SNAPSHOT_SYNC is true", async () => {
    process.env.ALLOW_LOCAL_SNAPSHOT_SYNC = "true";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    const res = await POST(makeRequest(JSON.stringify({ approved: true })));
    expect(res.status).toBe(403);
  });

  it("rejects cross-origin Origin headers with 403", async () => {
    process.env.ALLOW_LOCAL_SNAPSHOT_SYNC = "true";
    const res = await POST(
      makeRequest(JSON.stringify({ approved: true }), {
        origin: "https://evil.example.com",
      })
    );
    expect(res.status).toBe(403);
  });

  it("rejects cross-site Sec-Fetch-Site headers with 403", async () => {
    process.env.ALLOW_LOCAL_SNAPSHOT_SYNC = "true";
    const res = await POST(
      makeRequest(JSON.stringify({ approved: true }), {
        "sec-fetch-site": "cross-site",
      })
    );
    expect(res.status).toBe(403);
  });

  it("rejects non-JSON Content-Type with 415", async () => {
    process.env.ALLOW_LOCAL_SNAPSHOT_SYNC = "true";
    const res = await POST(
      makeRequest(JSON.stringify({ approved: true }), {
        "content-type": "text/plain",
      })
    );
    expect(res.status).toBe(415);
  });

  it("fixture mode returns read-only preview and NEVER writes public/flags.json", async () => {
    process.env.ALLOW_LOCAL_SNAPSHOT_SYNC = "true";
    const beforeContent = fs.readFileSync(SNAPSHOT_PATH, "utf8");

    const res = await POST(
      makeRequest(JSON.stringify({ approved: true, mode: "fixture" }))
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      ok: boolean;
      mode: string;
      wroteFile: boolean;
      flagCount: number;
    };
    expect(data.ok).toBe(true);
    expect(data.mode).toBe("fixture");
    expect(data.wroteFile).toBe(false);
    expect(data.flagCount).toBe(3);

    // Confirm public/flags.json was not modified
    expect(fs.readFileSync(SNAPSHOT_PATH, "utf8")).toBe(beforeContent);
  });
});
