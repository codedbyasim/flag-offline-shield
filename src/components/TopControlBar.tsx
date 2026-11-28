"use client";

import { ShieldCheck, Wifi, WifiOff } from "lucide-react";
import type { ApiConnectionStatus } from "@/lib/flagsmith-clients";

interface TopControlBarProps {
  simulateOutage: boolean;
  onToggleOutage: (next: boolean) => void;
  apiStatus: ApiConnectionStatus;
}

export function TopControlBar({
  simulateOutage,
  onToggleOutage,
  apiStatus,
}: TopControlBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#1F2937] bg-[#0B0F19]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Brand Logo + Track Badge */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#6366F1]/40 bg-[#6366F1]/15 text-[#6366F1]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-base font-semibold tracking-tight text-white">
                Flag Offline Shield
              </h1>
              <span className="rounded-full border border-[#6366F1]/40 bg-[#6366F1]/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
                Track 02 &amp; Track 04
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Flagsmith Defensive Coding &amp; Low-Token Agent Control Room
            </p>
          </div>
        </div>

        {/* Center: Live Connection Status Pill */}
        <div className="flex items-center justify-start lg:justify-center">
          {apiStatus === "CHECKING" && (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-slate-600/50 bg-slate-800/70 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-slate-200"
            >
              <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-400" />
              FLAGSMITH API: CHECKING
            </div>
          )}
          {apiStatus === "ONLINE" && (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/40 bg-[#10B981]/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-emerald-300"
            >
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <Wifi className="h-3.5 w-3.5" />
              FLAGSMITH API: ONLINE
            </div>
          )}
          {apiStatus === "UNREACHABLE" && (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-red-300"
            >
              <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
              <WifiOff className="h-3.5 w-3.5" />
              FLAGSMITH API: UNREACHABLE
            </div>
          )}
          {apiStatus === "SIMULATED_OUTAGE" && (
            <div
              role="status"
              className="inline-flex items-center gap-2 rounded-full border border-[#EF4444]/40 bg-[#EF4444]/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-red-300"
            >
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#EF4444] opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
              </span>
              <WifiOff className="h-3.5 w-3.5" />
              FLAGSMITH API: SIMULATED OUTAGE
            </div>
          )}
        </div>

        {/* Right: Interactive Outage Kill-Switch */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={simulateOutage}
            onClick={() => onToggleOutage(!simulateOutage)}
            className={`group flex items-center gap-3 rounded-lg border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              simulateOutage
                ? "border-[#EF4444]/60 bg-[#EF4444]/20 text-red-100 hover:bg-[#EF4444]/30"
                : "border-[#1F2937] bg-[#111827] text-slate-200 hover:border-[#6366F1]/50 hover:bg-[#161F33]"
            }`}
          >
            <span>Simulate Flagsmith API Outage</span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                simulateOutage ? "bg-[#EF4444]" : "bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  simulateOutage ? "translate-x-4.5" : "translate-x-1"
                }`}
              />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
