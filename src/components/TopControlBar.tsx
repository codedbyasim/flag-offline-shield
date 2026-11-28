"use client";

import { ShieldCheck, Wifi, WifiOff } from "lucide-react";
import type { ApiConnectionStatus } from "@/lib/flagsmith-clients";

interface TopControlBarProps {
  apiStatus: ApiConnectionStatus;
}

export function TopControlBar({ apiStatus }: TopControlBarProps) {
  return (
    <header className="z-30 border-b border-[#1F2937] bg-[#0B0F19]/95 backdrop-blur-md lg:sticky lg:top-0">
      <div className="mx-auto flex max-w-7xl flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#6366F1]/40 bg-[#6366F1]/15 text-[#6366F1]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-white">
              Flag Offline Shield
            </h1>
            <p className="text-[13px] text-slate-300">
              Flagsmith Defensive Coding &amp; Low-Token Agent Control Room
            </p>
          </div>
        </div>

        <div className="flex items-center justify-start sm:justify-end">
          {apiStatus === "CHECKING" && (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-slate-600/60 bg-slate-800/80 px-3.5 py-1.5 text-[13px] font-semibold tracking-wide text-slate-200"
            >
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-indigo-400" />
              FLAGSMITH API: CHECKING
            </div>
          )}
          {apiStatus === "ONLINE" && (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/50 bg-[#10B981]/15 px-3.5 py-1.5 text-[13px] font-semibold tracking-wide text-emerald-200"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
              <Wifi className="h-4 w-4" />
              FLAGSMITH API: ONLINE
            </div>
          )}
          {apiStatus === "UNREACHABLE" && (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-[#EF4444]/60 bg-[#EF4444]/15 px-3.5 py-1.5 text-[13px] font-semibold tracking-wide text-red-200"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
              <WifiOff className="h-4 w-4" />
              FLAGSMITH API: UNREACHABLE
            </div>
          )}
          {apiStatus === "SIMULATED_OUTAGE" && (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-[#EF4444]/60 bg-[#EF4444]/15 px-3.5 py-1.5 text-[13px] font-semibold tracking-wide text-red-200"
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#EF4444] opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
              </span>
              <WifiOff className="h-4 w-4" />
              FLAGSMITH API: SIMULATED OUTAGE
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
