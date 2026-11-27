"use client";

import { useState } from "react";
import { AlertCircle, Check, Copy, Zap } from "lucide-react";
import type { TokenBenchmarkData } from "@/lib/types";

interface TokenBenchmarkCardProps {
  benchmark: TokenBenchmarkData | null;
}

export function TokenBenchmarkCard({ benchmark }: TokenBenchmarkCardProps) {
  const [copied, setCopied] = useState(false);

  if (!benchmark) {
    return (
      <section
        aria-labelledby="token-benchmark-heading"
        className="flex flex-col justify-between rounded-xl border border-[#1F2937] bg-[#111827] p-5"
      >
        <div className="space-y-3">
          <h2
            id="token-benchmark-heading"
            className="text-sm font-semibold text-white"
          >
            Payload &amp; Estimated Token Measurements
          </h2>
          <div className="flex items-start gap-2.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
            <div>
              No measured benchmark found at{" "}
              <code className="font-mono">docs/token-benchmark.json</code>. Run{" "}
              <code className="font-mono">npm run benchmark:tokens</code>{" "}
              against live Flagsmith CLI to record real measurements.
            </div>
          </div>
        </div>
      </section>
    );
  }

  const {
    cliFlagList,
    skillDoc,
    referenceDocs,
    scriptOutputs,
    skillPromptAndScriptOutputsTotal,
    withAllReferencesTotal,
  } = benchmark;

  const filteredWidthPct =
    cliFlagList.unfilteredBytes > 0
      ? Math.max(
          4,
          Math.round(
            (cliFlagList.filteredBytes / cliFlagList.unfilteredBytes) * 100
          )
        )
      : 5;

  async function handleCopy() {
    if (!benchmark) return;
    await navigator.clipboard.writeText(benchmark.cliCommand);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section
      aria-labelledby="token-benchmark-heading"
      className="flex flex-col justify-between rounded-xl border border-[#1F2937] bg-[#111827] p-5"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="token-benchmark-heading"
                className="text-sm font-semibold text-white"
              >
                Measured Payload &amp; Token Estimates
              </h2>
              <span className="rounded bg-[#6366F1]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-300">
                Track 04
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Measured from live CLI ({benchmark.flagCount} flags) ·{" "}
              {new Date(benchmark.generatedAt).toLocaleString()}
            </p>
          </div>

          <div className="text-right">
            <div className="inline-flex items-center gap-1 text-2xl font-bold tracking-tight text-[#10B981]">
              <Zap className="h-5 w-5" />
              {cliFlagList.byteReductionPercent.toFixed(1)}%
            </div>
            <div className="text-[11px] font-medium text-slate-400">
              CLI Byte Reduction
            </div>
          </div>
        </div>

        {/* CLI Unfiltered vs Filtered Bar Comparison */}
        <div className="space-y-3 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                Unfiltered <code className="font-mono">flag list --json</code>
              </span>
              <span className="font-mono font-semibold text-red-300">
                {cliFlagList.unfilteredBytes.toLocaleString()} B (~
                {cliFlagList.unfilteredEstimatedTokens.toLocaleString()} est.
                tokens)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div className="h-full w-full rounded-full bg-gradient-to-r from-[#EF4444]/80 to-[#EF4444]" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-white">
                Filtered <code className="font-mono text-indigo-300">--json --jq</code>
              </span>
              <span className="font-mono font-semibold text-emerald-300">
                {cliFlagList.filteredBytes.toLocaleString()} B (~
                {cliFlagList.filteredEstimatedTokens.toLocaleString()} est.
                tokens)
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-emerald-400 transition-all duration-500"
                style={{ width: `${filteredWidthPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Full Demo Run Breakdown (SKILL.md + every script output) */}
        <div className="overflow-x-auto rounded-lg border border-[#1F2937] bg-[#0B0F19]">
          <table className="w-full text-left font-mono text-[11px]">
            <thead className="border-b border-[#1F2937] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2">Component</th>
                <th className="px-3 py-2 text-right">Bytes</th>
                <th className="px-3 py-2 text-right">Est. Tokens (B/4)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937] text-slate-300">
              <tr>
                <td className="px-3 py-1.5">{skillDoc.path}</td>
                <td className="px-3 py-1.5 text-right">
                  {skillDoc.bytes.toLocaleString()}
                </td>
                <td className="px-3 py-1.5 text-right">
                  ~{skillDoc.estimatedTokens.toLocaleString()}
                </td>
              </tr>
              {Object.entries(scriptOutputs).map(([name, metric]) => (
                <tr key={name}>
                  <td className="px-3 py-1.5">scripts/{name}</td>
                  <td className="px-3 py-1.5 text-right">
                    {metric.bytes.toLocaleString()}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    ~{metric.estimatedTokens.toLocaleString()}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#111827] font-semibold text-white">
                <td className="px-3 py-2">SKILL.md + 4 Script Outputs</td>
                <td className="px-3 py-2 text-right">
                  {skillPromptAndScriptOutputsTotal.totalBytes.toLocaleString()}
                </td>
                <td className="px-3 py-2 text-right text-emerald-300">
                  ~{skillPromptAndScriptOutputsTotal.totalEstimatedTokens.toLocaleString()}
                </td>
              </tr>
              {Object.entries(referenceDocs ?? {}).map(([name, metric]) => (
                <tr key={name} className="text-slate-400">
                  <td className="px-3 py-1.5">{name} (on-demand)</td>
                  <td className="px-3 py-1.5 text-right">
                    {metric.bytes.toLocaleString()}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    ~{metric.estimatedTokens.toLocaleString()}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#111827]/70 font-medium text-slate-200">
                <td className="px-3 py-1.5">
                  SKILL.md + All References + 4 Scripts
                </td>
                <td className="px-3 py-1.5 text-right">
                  {withAllReferencesTotal.totalBytes.toLocaleString()}
                </td>
                <td className="px-3 py-1.5 text-right">
                  ~{withAllReferencesTotal.totalEstimatedTokens.toLocaleString()}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-slate-400">
          Note: {benchmark.tokenEstimationMethod}. Excludes target-repo file
          reads, <code className="font-mono">git diff</code>, and chat prose.
        </p>
      </div>

      {/* Copyable Exact CLI Command */}
      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>Exact Low-Token CLI Command</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-slate-300 transition hover:bg-[#1F2937] hover:text-white cursor-pointer"
          >
            {copied ? (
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
        <div className="overflow-x-auto rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-2 font-mono text-[11px] text-indigo-200">
          {benchmark.cliCommand}
        </div>
      </div>
    </section>
  );
}
