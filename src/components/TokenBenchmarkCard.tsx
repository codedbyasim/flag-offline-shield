"use client";

import { useState } from "react";
import { Check, Copy, Zap } from "lucide-react";
import type { TokenBenchmarkData } from "@/lib/types";

interface TokenBenchmarkCardProps {
  benchmark: TokenBenchmarkData;
}

export function TokenBenchmarkCard({ benchmark }: TokenBenchmarkCardProps) {
  const [copied, setCopied] = useState(false);

  const filteredWidthPct =
    benchmark.unfilteredTokens > 0
      ? Math.max(
          4,
          Math.round(
            (benchmark.filteredTokens / benchmark.unfilteredTokens) * 100
          )
        )
      : 5;

  async function handleCopy() {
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
                Token Efficiency Benchmark
              </h2>
              <span className="rounded bg-[#6366F1]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-300">
                Track 04 Showcase
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              {benchmark.status === "verified"
                ? `Verified from docs/token-benchmark.json (${benchmark.flagCount} flags)`
                : "Projected baseline — live benchmark locks in Phase 4"}
            </p>
          </div>

          <div className="text-right">
            <div className="inline-flex items-center gap-1 text-2xl font-bold tracking-tight text-[#10B981]">
              <Zap className="h-5 w-5" />
              {benchmark.savingsPercent.toFixed(1)}%
            </div>
            <div className="text-[11px] font-medium text-slate-400">
              Tokens Saved
            </div>
          </div>
        </div>

        {/* Horizontal Bar Comparison */}
        <div className="space-y-3 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300">
                Unfiltered JSON / MCP Payload
              </span>
              <span className="font-mono font-semibold text-red-300">
                {benchmark.unfilteredTokens.toLocaleString()} tokens (
                {(benchmark.unfilteredBytes / 1024).toFixed(1)} KB)
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
              <div className="h-full w-full rounded-full bg-gradient-to-r from-[#EF4444]/80 to-[#EF4444]" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-white">
                Flag Offline Shield (
                <code className="font-mono text-indigo-300">--json --jq</code>)
              </span>
              <span className="font-mono font-semibold text-emerald-300">
                {benchmark.filteredTokens.toLocaleString()} tokens (
                {benchmark.filteredBytes} B)
              </span>
            </div>
            <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-emerald-400 transition-all duration-500"
                style={{ width: `${filteredWidthPct}%` }}
              />
            </div>
          </div>
        </div>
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
