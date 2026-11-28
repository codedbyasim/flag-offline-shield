"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  FileWarning,
  GitPullRequest,
  Info,
  ShieldCheck,
} from "lucide-react";
import type { AuditReport } from "@/lib/types";
import { buildSnapshotSyncPrCommand } from "@/lib/pr-command";

interface HumanApprovalGateProps {
  report: AuditReport | null;
  auditMode: "live" | "fixture";
  onSnapshotSynced: () => Promise<void>;
  syncEnabled: boolean;
  syncDisabledReason: string | null;
}

export function HumanApprovalGate({
  report,
  auditMode,
  onSnapshotSynced,
  syncEnabled,
  syncDisabledReason,
}: HumanApprovalGateProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showPrPreview, setShowPrPreview] = useState(false);
  const [copiedPr, setCopiedPr] = useState(false);

  const unprotectedCalls = report?.unprotectedCalls ?? [];
  const unprotectedInits = report?.unprotectedInits ?? [];

  const hasDemoAppFindings =
    unprotectedInits.some((item) =>
      item.file.includes("src/lib/flagsmith-clients")
    ) ||
    unprotectedCalls.some((item) =>
      item.file.includes("src/components/SplitComparisonHero")
    );

  const prCommand = buildSnapshotSyncPrCommand({
    liveFlags: report?.summary.liveFlags ?? 0,
    drifted: report?.summary.drifted ?? 0,
  });

  async function handleApproveAndSync() {
    if (!syncEnabled) return;
    setSyncing(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/sync-snapshot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved: true, mode: auditMode }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        wroteFile?: boolean;
        flagCount?: number;
        syncedAt?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Sync failed");
      }
      if (data.wroteFile === false) {
        setSyncMessage(
          data.message ||
            `Previewed ${data.flagCount ?? 0} fixture flags (read-only; public/flags.json was not modified).`
        );
      } else {
        setSyncMessage(
          `Approved & baked ${data.flagCount ?? 0} flags into public/flags.json at ${new Date(
            data.syncedAt ?? Date.now()
          ).toLocaleTimeString()}`
        );
        await onSnapshotSynced();
      }
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : "Failed to sync snapshot"
      );
    } finally {
      setSyncing(false);
    }
  }

  async function copyPrCommand() {
    await navigator.clipboard.writeText(prCommand);
    setCopiedPr(true);
    setTimeout(() => setCopiedPr(false), 2000);
  }

  const callsLabel = unprotectedCalls.length === 1 ? "call" : "calls";
  const initsLabel = unprotectedInits.length === 1 ? "init" : "inits";

  return (
    <section
      aria-labelledby="approval-gate-heading"
      className="flex flex-col rounded-xl border border-[#1F2937] bg-[#111827] p-5"
    >
      <div className="space-y-4">
        <div>
          <h2
            id="approval-gate-heading"
            className="text-base font-semibold text-white"
          >
            Human-in-the-Loop Approval Gate
          </h2>
          <p className="mt-0.5 text-sm text-slate-300">
            No file write, snapshot bake, or GitHub PR executes without explicit
            developer approval.
          </p>
        </div>

        {/* Unprotected Call Sites & SDK Inits */}
        <div className="space-y-2.5 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium text-slate-200">
              Detected Unprotected Call Sites &amp; Inits
            </span>
            <span className="font-mono text-[13px] text-amber-300">
              {unprotectedCalls.length} {callsLabel} ·{" "}
              {unprotectedInits.length} {initsLabel}
            </span>
          </div>

          {hasDemoAppFindings && (
            <div className="flex items-start gap-2 rounded-md border border-slate-700/80 bg-[#111827] px-3 py-2 text-[13px] text-slate-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6366F1]" />
              <span>
                These findings in the demo&apos;s unprotected code are
                intentional (they power the left comparison card). &ldquo;Approve
                &amp; Sync Snapshot&rdquo; updates{" "}
                <code className="font-mono">public/flags.json</code> only and
                does not modify source files.
              </span>
            </div>
          )}

          {unprotectedCalls.length === 0 && unprotectedInits.length === 0 ? (
            <p className="flex items-center gap-1.5 text-sm text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              All scanned SDK call sites have fallback protection.
            </p>
          ) : (
            <ul className="space-y-1.5 font-mono text-[13px]">
              {unprotectedInits.map((item) => (
                <li
                  key={`init-${item.file}-${item.line}`}
                  className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded bg-[#111827] px-3 py-2 text-amber-200"
                >
                  <span className="inline-flex min-w-0 items-start gap-2 break-all">
                    <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                    <span>
                      {item.file}:{item.line}
                    </span>
                  </span>
                  <span className="shrink-0 text-slate-300">
                    missing defaultFlags
                  </span>
                </li>
              ))}
              {unprotectedCalls.map((item) => (
                <li
                  key={`call-${item.file}-${item.line}-${item.call}`}
                  className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded bg-[#111827] px-3 py-2 text-red-200"
                >
                  <span className="inline-flex min-w-0 items-start gap-2 break-all">
                    <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                    <span>
                      {item.file}:{item.line}
                    </span>
                  </span>
                  <span className="shrink-0 text-slate-300">
                    {item.call}({item.flagName ?? ""})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {syncMessage && (
          <div className="rounded-lg border border-[#10B981]/50 bg-[#10B981]/15 px-3 py-2 text-sm text-emerald-200">
            {syncMessage}
          </div>
        )}
        {syncError && (
          <div className="rounded-lg border border-[#EF4444]/50 bg-[#EF4444]/15 px-3 py-2 text-sm text-red-200">
            {syncError}
          </div>
        )}

        {showPrPreview && (
          <div className="space-y-2 rounded-lg border border-[#6366F1]/40 bg-[#0B0F19] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold uppercase tracking-wider text-indigo-300">
                Human-Approved PR Command
              </span>
              <button
                type="button"
                onClick={copyPrCommand}
                className="inline-flex items-center gap-1 rounded bg-[#111827] px-2.5 py-1 text-[13px] text-slate-200 transition hover:text-white cursor-pointer"
              >
                {copiedPr ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#10B981]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-slate-200">
              {prCommand}
            </pre>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="mt-4 space-y-2 pt-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleApproveAndSync}
            disabled={syncing || !syncEnabled}
            title={!syncEnabled && syncDisabledReason ? syncDisabledReason : undefined}
            className="inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            {syncing ? "Baking public/flags.json..." : "Approve & Sync Snapshot"}
          </button>

          <button
            type="button"
            onClick={() => setShowPrPreview((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2 text-sm font-semibold text-slate-200 transition hover:border-[#6366F1]/50 hover:text-white cursor-pointer"
          >
            <GitPullRequest className="h-4 w-4 text-[#6366F1]" />
            {showPrPreview
              ? "Hide gh pr create Preview"
              : "Preview gh pr create Command"}
          </button>
        </div>

        {!syncEnabled && syncDisabledReason && (
          <p className="text-[13px] text-slate-300">{syncDisabledReason}</p>
        )}
      </div>
    </section>
  );
}
