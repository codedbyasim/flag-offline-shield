"use client";

import { useCallback, useEffect, useState } from "react";
import {
  deriveApiConnectionStatus,
  type SdkEvalResult,
} from "@/lib/flagsmith-clients";
import type {
  AuditReport,
  OfflineSnapshot,
  TokenBenchmarkData,
} from "@/lib/types";
import { TopControlBar } from "./TopControlBar";
import { SplitComparisonHero } from "./SplitComparisonHero";
import { DriftDiffViewer } from "./DriftDiffViewer";
import { HumanApprovalGate } from "./HumanApprovalGate";
import { TokenBenchmarkCard } from "./TokenBenchmarkCard";

interface ControlRoomProps {
  initialSnapshot: OfflineSnapshot;
  initialBenchmark: TokenBenchmarkData | null;
  syncEnabled: boolean;
  syncDisabledReason: string | null;
}

export function ControlRoom({
  initialSnapshot,
  initialBenchmark,
  syncEnabled,
  syncDisabledReason,
}: ControlRoomProps) {
  const [simulateOutage, setSimulateOutage] = useState(false);
  const [auditMode, setAuditMode] = useState<"live" | "fixture">("live");
  const [auditReport, setAuditReport] = useState<AuditReport | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [snapshot, setSnapshot] = useState<OfflineSnapshot>(initialSnapshot);
  const [benchmark] = useState<TokenBenchmarkData | null>(initialBenchmark);
  const [unprotectedSdkState, setUnprotectedSdkState] = useState<{
    loading: boolean;
    result: SdkEvalResult | null;
  }>({ loading: true, result: null });

  const apiStatus = deriveApiConnectionStatus({
    simulateOutage,
    loading: unprotectedSdkState.loading,
    unprotectedResult: unprotectedSdkState.result,
  });

  const runAudit = useCallback(async (mode: "live" | "fixture") => {
    setAuditLoading(true);
    try {
      const res = await fetch(`/api/audit?mode=${mode}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as AuditReport;
        setAuditReport(data);
      } else {
        let errorMessage = `Audit request failed (HTTP ${res.status})`;
        try {
          const errBody = (await res.json()) as { error?: string };
          if (errBody?.error) errorMessage = errBody.error;
        } catch {
          // ignore JSON parse failure on error body
        }
        setAuditReport({
          source: mode === "fixture" ? "fixture" : "cli",
          snapshotPath: "public/flags.json",
          snapshotExists: Boolean(snapshot?.flags),
          summary: {
            liveFlags: 0,
            inSync: 0,
            drifted: 0,
            scannedFiles: 0,
            totalInits: 0,
            unprotectedInits: 0,
            totalCalls: 0,
            unprotectedCalls: 0,
          },
          drift: [],
          unprotectedInits: [],
          unprotectedCalls: [],
          cliError: errorMessage,
        });
      }
    } finally {
      setAuditLoading(false);
    }
  }, [snapshot]);

  const refreshSnapshot = useCallback(async () => {
    try {
      const res = await fetch(`/flags.json?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const parsed = (await res.json()) as OfflineSnapshot;
        if (parsed && parsed.flags) {
          setSnapshot(parsed);
        }
      }
    } catch {
      // Keep existing snapshot in memory if fetch fails
    }
  }, []);

  useEffect(() => {
    void runAudit(auditMode);
  }, [auditMode, runAudit]);

  const handleSnapshotSynced = useCallback(async () => {
    await refreshSnapshot();
    await runAudit(auditMode);
  }, [auditMode, refreshSnapshot, runAudit]);

  return (
    <div className="min-h-screen bg-[#0B0F19]">
      <TopControlBar apiStatus={apiStatus} />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-4 sm:px-6 lg:py-5">
        <SplitComparisonHero
          simulateOutage={simulateOutage}
          onToggleOutage={setSimulateOutage}
          offlineFlags={snapshot.flags}
          onUnprotectedStateChange={setUnprotectedSdkState}
        />

        <DriftDiffViewer
          report={auditReport}
          loading={auditLoading}
          auditMode={auditMode}
          onChangeMode={setAuditMode}
          onRunAudit={() => void runAudit(auditMode)}
        />

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <HumanApprovalGate
            report={auditReport}
            auditMode={auditMode}
            onSnapshotSynced={handleSnapshotSynced}
            syncEnabled={syncEnabled}
            syncDisabledReason={syncDisabledReason}
          />
          <TokenBenchmarkCard benchmark={benchmark} />
        </div>
      </main>
    </div>
  );
}
