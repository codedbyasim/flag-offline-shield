import { createFlagsmithInstance, FlagSource } from "flagsmith/isomorphic";
import type { IFlagsmith, IFlags } from "flagsmith/types";
import type { OfflineFlagEntry } from "./types";

export const UNREACHABLE_API_URL = "http://127.0.0.1:59999/api/v1/";
export const LIVE_API_URL =
  process.env.NEXT_PUBLIC_FLAGSMITH_API_URL ||
  "https://edge.api.flagsmith.com/api/v1/";

export const CLIENT_ENVIRONMENT_KEY =
  process.env.NEXT_PUBLIC_FLAGSMITH_ENVIRONMENT_KEY || "Tzr9T82NVBStFsWXsDjo3k";

export type EvalSource = "live" | "offline-default" | "cached" | "failed";

export type ApiConnectionStatus =
  | "CHECKING"
  | "ONLINE"
  | "UNREACHABLE"
  | "SIMULATED_OUTAGE";

export interface SdkEvalResult {
  instance: IFlagsmith;
  source: EvalSource;
  sdkSource: FlagSource;
  apiUrl: string;
  latencyMs: number;
  errorMessage?: string;
}

export function deriveApiConnectionStatus(params: {
  simulateOutage: boolean;
  loading: boolean;
  unprotectedResult: SdkEvalResult | null;
}): ApiConnectionStatus {
  const { simulateOutage, loading, unprotectedResult } = params;
  if (loading || !unprotectedResult) {
    return "CHECKING";
  }
  if (simulateOutage) {
    return "SIMULATED_OUTAGE";
  }
  if (
    unprotectedResult.sdkSource === FlagSource.SERVER &&
    !unprotectedResult.errorMessage
  ) {
    return "ONLINE";
  }
  return "UNREACHABLE";
}

function formatError(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: unknown }).cause;
    if (cause instanceof Error && cause.message) {
      return `${err.message} (${cause.message})`;
    }
    return err.message;
  }
  if (typeof err === "string" && err.trim()) {
    return err.trim();
  }
  return "Flagsmith request failed";
}

function resolveEvalSource(
  instance: IFlagsmith,
  networkError: unknown
): EvalSource {
  const sdkSource = instance.loadingState?.source ?? FlagSource.NONE;
  const allFlags = instance.getAllFlags();
  const hasAnyFlags = Boolean(allFlags && Object.keys(allFlags).length > 0);

  if (!networkError && sdkSource === FlagSource.SERVER) {
    return "live";
  }
  if (sdkSource === FlagSource.DEFAULT_FLAGS && hasAnyFlags) {
    return "offline-default";
  }
  if (sdkSource === FlagSource.CACHE && hasAnyFlags) {
    return "cached";
  }
  return "failed";
}

/**
 * Intentionally UNPROTECTED Flagsmith SDK initializer (Before Flag Offline Shield).
 * Configures NO defaultFlags and NO local cache.
 * Result source is derived strictly from real SDK state and network outcome.
 */
export async function initVulnerableFlagsmith(
  apiUrl: string,
  environmentID: string = CLIENT_ENVIRONMENT_KEY
): Promise<SdkEvalResult> {
  const instance = createFlagsmithInstance();
  const started = performance.now();

  let networkError: unknown = null;

  try {
    await instance.init({
      environmentID,
      api: apiUrl,
      cacheFlags: false,
      enableLogs: false,
      onError: (err: unknown) => {
        networkError = err;
      },
    });
  } catch (err) {
    networkError = err;
  }

  const effectiveError = networkError ?? instance.loadingState?.error ?? null;
  const latencyMs = Math.round(performance.now() - started);
  const source = resolveEvalSource(instance, effectiveError);
  const sdkSource = instance.loadingState?.source ?? FlagSource.NONE;

  return {
    instance,
    source,
    sdkSource,
    apiUrl,
    latencyMs,
    ...(effectiveError ? { errorMessage: formatError(effectiveError) } : {}),
  };
}

/**
 * SHIELDED Flagsmith SDK initializer (After Flag Offline Shield).
 * Hydrates `defaultFlags` from baked `public/flags.json` and enables browser caching.
 * Result source is derived strictly from real SDK state (`loadingState.source`) and network outcome.
 */
export async function initShieldedFlagsmith(
  apiUrl: string,
  offlineFlags: Record<string, OfflineFlagEntry>,
  environmentID: string = CLIENT_ENVIRONMENT_KEY
): Promise<SdkEvalResult> {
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

  let networkError: unknown = null;

  try {
    await instance.init({
      environmentID,
      api: apiUrl,
      defaultFlags,
      cacheFlags: typeof window !== "undefined",
      enableLogs: false,
      onError: (err: unknown) => {
        networkError = err;
      },
    });
  } catch (err) {
    networkError = err;
  }

  const effectiveError = networkError ?? instance.loadingState?.error ?? null;
  const latencyMs = Math.round(performance.now() - started);
  const source = resolveEvalSource(instance, effectiveError);
  const sdkSource = instance.loadingState?.source ?? FlagSource.NONE;

  return {
    instance,
    source,
    sdkSource,
    apiUrl,
    latencyMs,
    ...(effectiveError ? { errorMessage: formatError(effectiveError) } : {}),
  };
}
