export type DriftStatus =
  | "IN_SYNC"
  | "DRIFTED"
  | "MISSING_IN_SNAPSHOT"
  | "STALE_IN_SNAPSHOT";

export interface FlagValuePair {
  enabled: boolean;
  value: string | number | boolean | null;
}

export interface FlagDriftItem {
  name: string;
  status: DriftStatus;
  live: FlagValuePair | null;
  local: FlagValuePair | null;
}

export interface CallSiteFinding {
  file: string;
  line: number;
  call: string;
  flagName: string | null;
  hasInlineFallback: boolean;
}

export interface SdkInitFinding {
  file: string;
  line: number;
  init: string;
  hasOfflineDefaults: boolean;
}

export interface AuditReport {
  source: "cli" | "fixture";
  snapshotPath: string;
  snapshotExists: boolean;
  liveCount: number;
  inSyncCount: number;
  driftCount: number;
  unprotectedCalls: number;
  unprotectedInits: number;
  flags: FlagDriftItem[];
  drift: FlagDriftItem[];
  sdkInits: SdkInitFinding[];
  callSites: CallSiteFinding[];
  cliError?: string;
  auditedAt?: string;
}

export interface OfflineFlagEntry {
  id?: number;
  enabled: boolean;
  value: string | number | boolean | null;
}

export interface OfflineSnapshot {
  api?: string;
  environmentID?: string;
  flags: Record<string, OfflineFlagEntry>;
}

export interface TokenBenchmarkData {
  status: "verified" | "pending";
  generatedAt: string | null;
  flagCount: number;
  unfilteredBytes: number;
  filteredBytes: number;
  unfilteredTokens: number;
  filteredTokens: number;
  savingsPercent: number;
  cliCommand: string;
}
