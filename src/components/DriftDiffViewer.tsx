"use client";

import { CheckCircle2, RefreshCw, Terminal } from "lucide-react";
import type { AuditReport, DriftStatus, FlagValuePair } from "@/lib/types";

interface DriftDiffViewerProps {
  report: AuditReport | null;
  loading: boolean;
  auditMode: "live" | "fixture";
  onChangeMode: (mode: "live" | "fixture") => void;
  onRunAudit: () => void;
}

function formatState(pair: FlagValuePair | null): string {
  if (!pair) return "—";
  const state = pair.enabled ? "ON" : "OFF";
  return pair.value !== null && pair.value !== undefined
    ? `${state} · ${JSON.stringify(pair.value)}`
    : state;
}

function StatusBadge({ status }: { status: DriftStatus }) {
  const styles: Record<DriftStatus, string> = {
    IN_SYNC: "border-[#10B981]/50 bg-[#10B981]/15 text-emerald-200",
    DRIFTED: "border-[#F59E0B]/50 bg-[#F59E0B]/15 text-amber-200",
    MISSING_IN_SNAPSHOT: "border-[#EF4444]/50 bg-[#EF4444]/15 text-red-200",
    STALE_IN_SNAPSHOT: "border-slate-600 bg-slate-800 text-slate-200",
  };

  const labels: Record<DriftStatus, string> = {
    IN_SYNC: "IN SYNC",
    DRIFTED: "DRIFTED",
    MISSING_IN_SNAPSHOT: "MISSING",
    STALE_IN_SNAPSHOT: "STALE LOCAL",
  };

  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[13px] font-semibold ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

export function DriftDiffViewer({
  report,
  loading,
  auditMode,
  onChangeMode,
  onRunAudit,
}: DriftDiffViewerProps) {
  const isCleanInSync =
    Boolean(report) && !report?.cliError && (report?.drift.length ?? 0) === 0;

  return (
    <section
      aria-labelledby="drift-diff-heading"
      className="rounded-xl border border-[#1F2937] bg-[#111827] p-5"
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="drift-diff-heading"
            className="text-base font-semibold text-white"
          >
            Live Drift Diff Viewer
          </h2>
          <p className="mt-0.5 text-[13px] text-slate-300">
            Comparing Live Flagsmith CLI (
            <code className="font-mono text-indigo-300">--json --jq</code>) vs.
            local <code className="font-mono">public/flags.json</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#1F2937] bg-[#0B0F19] p-0.5 text-[13px]">
            <button
              type="button"
              onClick={() => onChangeMode("live")}
              className={`rounded-md px-3 py-1.5 font-medium transition cursor-pointer ${
                auditMode === "live"
                  ? "bg-[#6366F1] text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Live CLI
            </button>
            <button
              type="button"
              onClick={() => onChangeMode("fixture")}
              className={`rounded-md px-3 py-1.5 font-medium transition cursor-pointer ${
                auditMode === "fixture"
                  ? "bg-[#6366F1] text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Demo Fixture
            </button>
          </div>

          <button
            type="button"
            onClick={onRunAudit}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Run Low-Token CLI Audit
          </button>
        </div>
      </div>

      {report?.cliError && (
        <div className="mb-4 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 font-mono text-[13px] text-amber-200 break-words">
          {report.cliError}
        </div>
      )}

      {isCleanInSync && report ? (
        <div
          role="status"
          className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium ${
            report.summary.liveFlags > 0
              ? "border-[#10B981]/50 bg-[#10B981]/15 text-emerald-200"
              : "border-slate-700 bg-[#0B0F19] text-slate-300"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>
            {report.summary.liveFlags > 0
              ? `All ${report.summary.liveFlags} live flags are in sync with ${report.snapshotPath} (0 drift rows).`
              : "No live flags returned."}
          </span>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#1F2937]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#1F2937] bg-[#0B0F19] text-[13px] uppercase tracking-wider text-slate-300">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Flag Name</th>
                <th className="px-4 py-2.5 font-semibold">Live State</th>
                <th className="px-4 py-2.5 font-semibold">Offline Snapshot</th>
                <th className="px-4 py-2.5 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937] bg-[#111827]">
              {!report ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-5 text-center text-sm text-slate-300"
                  >
                    {loading
                      ? "Running check-drift.mjs..."
                      : "Click 'Run Low-Token CLI Audit' or switch to 'Demo Fixture' to inspect drift."}
                  </td>
                </tr>
              ) : report.drift.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-5 text-center text-sm text-amber-200"
                  >
                    Audit failed — see CLI error above.
                  </td>
                </tr>
              ) : (
                report.drift.map((flag) => (
                  <tr
                    key={flag.name}
                    className="transition hover:bg-[#161F33]/60"
                  >
                    <td className="px-4 py-3 font-mono font-medium text-white break-words">
                      {flag.name}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200 break-words">
                      {formatState(flag.live)}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300 break-words">
                      {formatState(flag.local)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <StatusBadge status={flag.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-300">
        <span className="inline-flex items-start gap-1.5 font-mono break-all">
          <Terminal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#6366F1]" />
          <span>
            node skills/flag-offline-shield/scripts/check-drift.mjs --src ./src
            --snapshot ./public/flags.json
          </span>
        </span>
        {report && (
          <span className="font-mono">
            Live: {report.summary.liveFlags} · In Sync: {report.summary.inSync}{" "}
            · Drift: {report.summary.drifted}
          </span>
        )}
      </div>
    </section>
  );
}
