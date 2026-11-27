import { createFlagsmithInstance } from "flagsmith";
import type { IFlagsmith, IFlags } from "flagsmith/types";
import type { OfflineFlagEntry } from "./types";

export const UNREACHABLE_API_URL = "http://127.0.0.1:1/api/v1/";
export const LIVE_API_URL =
  process.env.NEXT_PUBLIC_FLAGSMITH_API_URL ||
  "https://edge.api.flagsmith.com/api/v1/";

export const CLIENT_ENVIRONMENT_KEY =
  process.env.NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY || "Tzr9T82NVBStFsWXsDjo3k";

export interface SdkEvalResult {
  instance: IFlagsmith;
  source: "live" | "offline-default" | "failed";
  apiUrl: string;
  latencyMs: number;
  errorMessage?: string;
}

/**
 * Intentionally UNPROTECTED Flagsmith SDK initializer (Before Flag Offline Shield).
 * Configures NO defaultFlags and NO local cache. If the API is unreachable,
 * network evaluation rejects and flag reads return undefined.
 */
export async function initVulnerableFlagsmith(
  simulateOutage: boolean
): Promise<SdkEvalResult> {
  const apiUrl = simulateOutage ? UNREACHABLE_API_URL : LIVE_API_URL;
  const instance = createFlagsmithInstance();
  const started = performance.now();

  try {
    await instance.init({
      environmentID: CLIENT_ENVIRONMENT_KEY,
      api: apiUrl,
      cacheFlags: false,
      enableLogs: false,
    });

    const latencyMs = Math.round(performance.now() - started);
    if (simulateOutage) {
      return {
        instance,
        source: "failed",
        apiUrl,
        latencyMs,
        errorMessage: `Network error: Failed to reach ${apiUrl} (no defaultFlags configured)`,
      };
    }

    return {
      instance,
      source: "live",
      apiUrl,
      latencyMs,
    };
  } catch (err) {
    return {
      instance,
      source: "failed",
      apiUrl,
      latencyMs: Math.round(performance.now() - started),
      errorMessage:
        err instanceof Error
          ? err.message
          : `Failed to fetch flags from ${apiUrl}`,
    };
  }
}

/**
 * SHIELDED Flagsmith SDK initializer (After Flag Offline Shield).
 * Hydrates `defaultFlags` directly from baked `public/flags.json` and enables
 * local caching so an API outage fails over cleanly with zero crashes.
 */
export async function initShieldedFlagsmith(
  simulateOutage: boolean,
  offlineFlags: Record<string, OfflineFlagEntry>
): Promise<SdkEvalResult> {
  const apiUrl = simulateOutage ? UNREACHABLE_API_URL : LIVE_API_URL;
  const instance = createFlagsmithInstance();
  const started = performance.now();

  const defaultFlags: IFlags = {};
  for (const [key, entry] of Object.entries(offlineFlags)) {
    defaultFlags[key] = {
      id: entry.id ?? 0,
      enabled: Boolean(entry.enabled),
      value: entry.value,
    };
  }

  let networkFailed = false;
  let errorMessage: string | undefined;

  try {
    await instance.init({
      environmentID: CLIENT_ENVIRONMENT_KEY,
      api: apiUrl,
      defaultFlags,
      cacheFlags: true,
      enableLogs: false,
      onError: (err: unknown) => {
        networkFailed = true;
        errorMessage =
          err instanceof Error
            ? err.message
            : `Unreachable endpoint ${apiUrl}`;
      },
    });
  } catch (err) {
    networkFailed = true;
    errorMessage =
      err instanceof Error ? err.message : `Unreachable endpoint ${apiUrl}`;
  }

  const latencyMs = Math.round(performance.now() - started);
  const servingOffline = simulateOutage || networkFailed;

  return {
    instance,
    source: servingOffline ? "offline-default" : "live",
    apiUrl,
    latencyMs,
    ...(servingOffline
      ? {
          errorMessage:
            errorMessage ??
            `API unreachable (${apiUrl}) — serving baked defaults from public/flags.json`,
        }
      : {}),
  };
}
