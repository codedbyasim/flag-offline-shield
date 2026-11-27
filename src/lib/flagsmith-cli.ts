import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

function quoteWinArg(arg: string): string {
  if (/[\s|&<>^"%!]/.test(arg)) {
    return `"${arg.replace(/"/g, '\\"')}"`;
  }
  return arg;
}

export function runFlagsmithCli(
  cliArgs: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number } = {}
) {
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;
  const timeout = options.timeout ?? 15000;

  if (process.platform === "win32") {
    const cmdLine = ["flagsmith", ...cliArgs.map(quoteWinArg)].join(" ");
    return spawnSync(cmdLine, {
      cwd,
      env,
      encoding: "utf8",
      shell: true,
      timeout,
    });
  }

  return spawnSync("flagsmith", cliArgs, {
    cwd,
    env,
    encoding: "utf8",
    timeout,
  });
}

export interface EvaluatedSnapshot {
  api?: string;
  flags: Record<string, { enabled: boolean; value: unknown }>;
  [key: string]: unknown;
}

/**
 * Runs `flagsmith eval --js` using `--sdk-api-url` (when FLAGSMITH_SDK_API_URL is set)
 * and strictly validates output so CLI 2.0.0 exit-0 failures can never corrupt snapshots.
 */
export function runFlagsmithEvalJs(
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}
): EvaluatedSnapshot {
  const env = options.env ?? { ...process.env };
  const cliArgs = ["eval", "--js"];

  if (env.FLAGSMITH_SDK_API_URL) {
    cliArgs.push("--sdk-api-url", env.FLAGSMITH_SDK_API_URL);
  }

  const result = runFlagsmithCli(cliArgs, {
    cwd: options.cwd,
    env,
  });

  if (result.error) {
    throw new Error(`Failed to execute flagsmith CLI: ${result.error.message}`);
  }

  const stderr = (result.stderr ?? "").trim();
  const stdout = (result.stdout ?? "").trim();

  if (result.status !== 0) {
    const details = [stderr, stdout].filter(Boolean).join(" | ");
    throw new Error(
      `flagsmith eval --js exited with code ${result.status}${details ? `: ${details}` : ""}`
    );
  }

  if (!stdout) {
    throw new Error(
      `flagsmith eval --js returned empty stdout.${stderr ? ` stderr: ${stderr}` : ""}`
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch (err) {
    throw new Error(
      `flagsmith eval --js returned non-JSON output: ${stdout.slice(0, 300)}${
        stderr ? ` | stderr: ${stderr}` : ""
      } (${err instanceof Error ? err.message : String(err)})`
    );
  }

  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    !("flags" in parsed)
  ) {
    throw new Error(
      `flagsmith eval --js returned unexpected JSON shape (missing "flags" object): ${stdout.slice(0, 300)}`
    );
  }

  const candidate = parsed as Record<string, unknown>;
  if (
    !candidate.flags ||
    typeof candidate.flags !== "object" ||
    Array.isArray(candidate.flags)
  ) {
    throw new Error(
      `flagsmith eval --js returned invalid "flags" field (expected object): ${stdout.slice(0, 300)}`
    );
  }

  return candidate as EvaluatedSnapshot;
}

/**
 * Atomically writes a validated snapshot object to disk so a failed CLI call
 * can never truncate or overwrite the existing snapshot.
 */
export function writeSnapshotAtomically(
  snapshotPath: string,
  snapshot: EvaluatedSnapshot
): void {
  const dir = path.dirname(snapshotPath);
  fs.mkdirSync(dir, { recursive: true });
  const tempPath = `${snapshotPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(snapshot, null, 2) + "\n", "utf8");
  fs.renameSync(tempPath, snapshotPath);
}
