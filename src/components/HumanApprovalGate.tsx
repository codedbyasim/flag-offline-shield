"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  FileWarning,
  GitPullRequest,
  ShieldCheck,
} from "lucide-react";
import type { AuditReport } from "@/lib/types";

interface HumanApprovalGateProps {
  report: AuditReport | null;
  auditMode: "live" | "fixture";
  onSnapshotSynced: () => Promise<void>;
}

export function HumanApprovalGate({
  report,
  auditMode,
  onSnapshotSynced,
}: HumanApprovalGateProps) {
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showPrPreview, setShowPrPreview] = useState(false);
  const [copiedPr, setCopiedPr] = useState(false);

  const unprotectedCalls = report?.unprotectedCalls ?? [];
  const unprotectedInits = report?.unprotectedInits ?? [];

  const prCommand = [
    "git checkout -b chore/flag-offline-shield-sync",
    "flagsmith eval --js > public/flags.json.tmp && mv public/flags.json.tmp public/flags.json",
    "git add public/flags.json src/",
    'git commit -m "chore(flags): sync offline defaults & harden fallbacks"',
    `gh pr create --title "chore(flags): sync offline defaults & harden Flagsmith fallbacks" --body "Synced ${report?.summary.liveFlags ?? 0} live flags, resolved ${report?.summary.drifted ?? 0} drift items."`,
  ].join(" && \\\n  ");

  async function handleApproveAndSync() {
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

  return (
    <section
      aria-labelledby="approval-gate-heading"
      className="flex flex-col justify-between rounded-xl border border-[#1F2937] bg-[#111827] p-5"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="approval-gate-heading"
                className="text-sm font-semibold text-white"
              >
                Human-in-the-Loop Approval Gate
              </h2>
              <span className="rounded bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                Track 02 Safety
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              No file write, snapshot bake, or GitHub PR executes without
              explicit developer approval.
            </p>
          </div>
        </div>

        {/* Unprotected Call Sites & SDK Inits */}
        <div className="space-y-2 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-200">
              Detected Unprotected Call Sites &amp; Inits
            </span>
            <span className="font-mono text-[11px] text-amber-300">
              {unprotectedCalls.length} calls · {unprotectedInits.length} inits
            </span>
          </div>

          {unprotectedCalls.length === 0 && unprotectedInits.length === 0 ? (
            <p className="flex items-center gap-1.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              All scanned SDK call sites have fallback protection.
            </p>
          ) : (
            <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1 font-mono text-[11px]">
              {unprotectedInits.map((item) => (
                <li
                  key={`init-${item.file}-${item.line}`}
                  className="flex items-center gap-2 rounded bg-[#111827] px-2.5 py-1.5 text-amber-200"
                >
                  <FileWarning className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" />
                  <span className="truncate">
                    {item.file}:{item.line}
                  </span>
                  <span className="ml-auto shrink-0 text-slate-400">
                    missing defaultFlags
                  </span>
                </li>
              ))}
              {unprotectedCalls.map((item) => (
                <li
                  key={`call-${item.file}-${item.line}-${item.call}`}
                  className="flex items-center gap-2 rounded bg-[#111827] px-2.5 py-1.5 text-red-200"
                >
                  <FileWarning className="h-3.5 w-3.5 shrink-0 text-[#EF4444]" />
                  <span className="truncate">
                    {item.file}:{item.line}
                  </span>
                  <span className="ml-auto shrink-0 text-slate-400">
                    {item.call}({item.flagName ?? ""})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {syncMessage && (
          <div className="rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs text-emerald-200">
            {syncMessage}
          </div>
        )}
        {syncError && (
          <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-red-200">
            {syncError}
          </div>
        )}

        {showPrPreview && (
          <div className="space-y-2 rounded-lg border border-[#6366F1]/35 bg-[#0B0F19] p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                Human-Approved PR Command
              </span>
              <button
                type="button"
                onClick={copyPrCommand}
                className="inline-flex items-center gap-1 rounded bg-[#111827] px-2 py-1 text-[11px] text-slate-300 transition hover:text-white cursor-pointer"
              >
                {copiedPr ? (
                  <>
                    <Check className="h-3 w-3 text-[#10B981]" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-slate-300">
              {prCommand}
            </pre>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5 pt-2">
        <button
          type="button"
          onClick={handleApproveAndSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 rounded-lg bg-[#10B981] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          {syncing ? "Baking public/flags.json..." : "Approve & Sync Snapshot"}
        </button>

        <button
          type="button"
          onClick={() => setShowPrPreview((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#6366F1]/50 hover:text-white cursor-pointer"
        >
          <GitPullRequest className="h-3.5 w-3.5 text-[#6366F1]" />
          {showPrPreview
            ? "Hide gh pr create Preview"
            : "Preview gh pr create Command"}
        </button>
      </div>
    </section>
  );
}
