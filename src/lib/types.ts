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
  status: Exclude<DriftStatus, "IN_SYNC">;
  live: FlagValuePair | null;
  local: FlagValuePair | null;
}

export interface CallSiteFinding {
  file: string;
  line: number;
  call: string;
  flagName: string | null;
  reason: string;
}

export interface SdkInitFinding {
  file: string;
  line: number;
  init: string;
  reason: string;
}

export interface AuditSummary {
  liveFlags: number;
  inSync: number;
  drifted: number;
  scannedFiles: number;
  totalInits: number;
  unprotectedInits: number;
  totalCalls: number;
  unprotectedCalls: number;
}

export interface AuditReport {
  source: "cli" | "fixture";
  snapshotPath: string;
  snapshotExists: boolean;
  summary: AuditSummary;
  drift: FlagDriftItem[];
  unprotectedInits: SdkInitFinding[];
  unprotectedCalls: CallSiteFinding[];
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

export interface ByteTokenMetric {
  bytes: number;
  estimatedTokens: number;
}

export interface TokenBenchmarkData {
  status: "measured";
  generatedAt: string;
  measurementSource: string;
  tokenEstimationMethod: string;
  flagCount: number;
  cliCommand: string;
  cliFlagList: {
    unfilteredBytes: number;
    unfilteredEstimatedTokens: number;
    filteredBytes: number;
    filteredEstimatedTokens: number;
    byteReductionPercent: number;
  };
  skillDoc: {
    path: string;
    bytes: number;
    estimatedTokens: number;
  };
  referenceDocs: Record<string, ByteTokenMetric>;
  scriptOutputs: Record<string, ByteTokenMetric>;
  skillPromptAndScriptOutputsTotal: {
    includedComponents: string[];
    notIncluded: string[];
    totalBytes: number;
    totalEstimatedTokens: number;
  };
  withAllReferencesTotal: {
    totalBytes: number;
    totalEstimatedTokens: number;
  };
}
