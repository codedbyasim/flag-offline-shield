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
        className="flex flex-col rounded-xl border border-[#1F2937] bg-[#111827] p-5"
      >
        <div className="space-y-3">
          <h2
            id="token-benchmark-heading"
            className="text-base font-semibold text-white"
          >
            Measured Payload &amp; Token Estimates
          </h2>
          <div className="flex items-start gap-2.5 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5 text-sm text-amber-200">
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

  const includedSet = new Set(
    skillPromptAndScriptOutputsTotal.includedComponents
  );
  const includedScriptCount =
    skillPromptAndScriptOutputsTotal.includedComponents.filter((item) =>
      item.startsWith("scripts/")
    ).length;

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
      className="flex flex-col rounded-xl border border-[#1F2937] bg-[#111827] p-5"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="token-benchmark-heading"
              className="text-base font-semibold text-white"
            >
              Measured Payload &amp; Token Estimates
            </h2>
            <p className="mt-0.5 text-[13px] text-slate-300">
              Measured from live CLI ({benchmark.flagCount} flags) ·{" "}
              {new Date(benchmark.generatedAt).toLocaleString()}
            </p>
          </div>

          <div className="text-right">
            <div className="inline-flex items-center gap-1 text-2xl font-bold tracking-tight text-[#10B981]">
              <Zap className="h-5 w-5" />
              {cliFlagList.byteReductionPercent.toFixed(1)}%
            </div>
            <div className="text-[13px] font-medium text-slate-300">
              CLI Byte Reduction
            </div>
          </div>
        </div>

        {/* CLI Unfiltered vs Filtered Bar Comparison */}
        <div className="space-y-3 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="text-slate-200">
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
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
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

        {/* 3 Always-Visible Summary Rows */}
        <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19]">
          <table className="w-full table-fixed text-left font-mono text-[13px]">
            <thead className="border-b border-[#1F2937] text-[13px] uppercase tracking-wider text-slate-300">
              <tr>
                <th className="w-[54%] px-2.5 py-2 sm:px-3">Component</th>
                <th className="w-[21%] px-2 py-2 text-right sm:px-3">Bytes</th>
                <th className="w-[25%] px-2.5 py-2 text-right sm:px-3">
                  Tokens (B/4)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937] text-slate-200">
              <tr>
                <td className="px-2.5 py-2 break-words sm:px-3">SKILL.md</td>
                <td className="whitespace-nowrap px-2 py-2 text-right sm:px-3">
                  {skillDoc.bytes.toLocaleString()}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right sm:px-3">
                  ~{skillDoc.estimatedTokens.toLocaleString()}
                </td>
              </tr>
              <tr className="bg-[#111827] font-semibold text-white">
                <td className="px-2.5 py-2 break-words sm:px-3">
                  SKILL.md + {includedScriptCount} script outputs
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-right sm:px-3">
                  {skillPromptAndScriptOutputsTotal.totalBytes.toLocaleString()}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right text-emerald-300 sm:px-3">
                  ~
                  {skillPromptAndScriptOutputsTotal.totalEstimatedTokens.toLocaleString()}
                </td>
              </tr>
              <tr>
                <td className="px-2.5 py-2 break-words sm:px-3">
                  SKILL.md + all references + {includedScriptCount} scripts
                </td>
                <td className="whitespace-nowrap px-2 py-2 text-right sm:px-3">
                  {withAllReferencesTotal.totalBytes.toLocaleString()}
                </td>
                <td className="whitespace-nowrap px-2.5 py-2 text-right sm:px-3">
                  ~{withAllReferencesTotal.totalEstimatedTokens.toLocaleString()}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Collapsible Per-file Breakdown */}
        <details className="rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-200 hover:text-white">
            Per-file breakdown
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full table-fixed text-left font-mono text-[13px]">
              <thead className="border-b border-[#1F2937] text-[13px] uppercase tracking-wider text-slate-300">
                <tr>
                  <th className="w-[56%] px-2 py-1.5">File / Script Output</th>
                  <th className="w-[20%] px-2 py-1.5 text-right">Bytes</th>
                  <th className="w-[24%] px-2 py-1.5 text-right">
                    Tokens (B/4)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2937] text-slate-300">
                <tr>
                  <td className="px-2 py-1.5 break-all">{skillDoc.path}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right">
                    {skillDoc.bytes.toLocaleString()}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right">
                    ~{skillDoc.estimatedTokens.toLocaleString()}
                  </td>
                </tr>
                {Object.entries(scriptOutputs).map(([name, metric]) => {
                  const isIncluded = includedSet.has(`scripts/${name}`);
                  return (
                    <tr key={name}>
                      <td className="px-2 py-1.5 break-all">
                        scripts/{name}
                        {!isIncluded && (
                          <span className="text-slate-400">
                            {" "}
                            (optional, not in totals)
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right">
                        {metric.bytes.toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right">
                        ~{metric.estimatedTokens.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
                {Object.entries(referenceDocs ?? {}).map(([name, metric]) => (
                  <tr key={name}>
                    <td className="px-2 py-1.5 break-all">
                      {name} (on-demand)
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right">
                      {metric.bytes.toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-right">
                      ~{metric.estimatedTokens.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>

        <p className="text-[13px] text-slate-300">
          Note: {benchmark.tokenEstimationMethod}. Excludes target-repo file
          reads, <code className="font-mono">git diff</code>, and chat prose.
        </p>
      </div>

      {/* Copyable Exact CLI Command */}
      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-[13px] text-slate-300">
          <span>Exact Low-Token CLI Command</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-slate-200 transition hover:bg-[#1F2937] hover:text-white cursor-pointer"
          >
            {copied ? (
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
        <div className="rounded-lg border border-[#1F2937] bg-[#0B0F19] px-3 py-2 font-mono text-[13px] text-indigo-200 whitespace-pre-wrap break-words">
          {benchmark.cliCommand}
        </div>
      </div>
    </section>
  );
}
