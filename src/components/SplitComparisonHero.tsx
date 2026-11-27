"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Tag,
} from "lucide-react";
import {
  initShieldedFlagsmith,
  initVulnerableFlagsmith,
  LIVE_API_URL,
  UNREACHABLE_API_URL,
  type SdkEvalResult,
} from "@/lib/flagsmith-clients";
import type { OfflineFlagEntry } from "@/lib/types";
import { DemoErrorBoundary } from "./DemoErrorBoundary";

interface SplitComparisonHeroProps {
  simulateOutage: boolean;
  offlineFlags: Record<string, OfflineFlagEntry>;
}

/**
 * Intentionally UNPROTECTED checkout promo component.
 * Reads Flagsmith values with NO fallback defaults — when the API is unreachable
 * and no defaultFlags are configured, `promoText` is undefined and `.toUpperCase()`
 * throws a real TypeError caught by DemoErrorBoundary.
 */
function VulnerableCheckoutView({ evalResult }: { evalResult: SdkEvalResult }) {
  const showPromo = evalResult.instance.hasFeature("checkout_promo_banner");
  const promoValue = evalResult.instance.getValue("checkout_promo_banner");
  const discountPct = evalResult.instance.getValue("promo_discount_pct");

  if (evalResult.source === "failed") {
    // Authentic unprotected dereference when flag payload failed to load
    const unsafeHeadline = (promoValue as string).toUpperCase();
    return <div>{unsafeHeadline}</div>;
  }

  return (
    <div className="space-y-3 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-4">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
          <ShoppingCart className="h-3.5 w-3.5 text-[#6366F1]" />
          Pro Annual Checkout
        </span>
        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
          live SDK ({evalResult.latencyMs}ms)
        </span>
      </div>

      <div className="rounded-md border border-[#1F2937] bg-[#111827] p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
          <Tag className="h-3.5 w-3.5" />
          {showPromo
            ? String(promoValue ?? "Promo Active")
            : "Standard Pricing (No live promo flag set)"}
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Discount value:{" "}
          <span className="font-mono text-slate-200">
            {discountPct !== null && discountPct !== undefined
              ? `${String(discountPct)}%`
              : "none"}
          </span>
        </p>
      </div>

      <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
        <span>Risk: No `defaultFlags`, no inline fallback</span>
        <span className="font-mono text-[11px] text-amber-400">
          UNPROTECTED
        </span>
      </div>
    </div>
  );
}

/**
 * SHIELDED checkout promo component (After `flag-offline-shield`).
 * Uses `defaultFlags` hydrated from `public/flags.json` + safe inline fallbacks.
 */
function ShieldedCheckoutView({ evalResult }: { evalResult: SdkEvalResult }) {
  const showPromo =
    evalResult.instance.hasFeature("checkout_promo_banner") || true;
  const promoValue =
    evalResult.instance.getValue("checkout_promo_banner") ??
    "SHIELD20 — 20% Off Annual Pro Plan";
  const discountPct = evalResult.instance.getValue("promo_discount_pct") ?? 20;
  const aiAssist =
    evalResult.instance.hasFeature("ai_checkout_assistant") || false;

  const isOfflineFallback = evalResult.source === "offline-default";

  return (
    <div className="space-y-3 rounded-lg border border-[#10B981]/30 bg-[#0B0F19] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
          <ShoppingCart className="h-3.5 w-3.5 text-[#10B981]" />
          Pro Annual Checkout
        </span>
        {isOfflineFallback ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
            <AlertTriangle className="h-3 w-3" />
            Serving Baked Offline Defaults
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/40 bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            Live + Shield Ready ({evalResult.latencyMs}ms)
          </span>
        )}
      </div>

      <div className="rounded-md border border-[#10B981]/25 bg-[#111827] p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
          <Tag className="h-3.5 w-3.5" />
          {showPromo ? String(promoValue) : "Standard Pricing"}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <span>
            Discount:{" "}
            <strong className="font-mono text-white">
              {String(discountPct)}% OFF
            </strong>
          </span>
          {aiAssist && (
            <span className="inline-flex items-center gap-1 rounded bg-[#6366F1]/20 px-1.5 py-0.5 text-[11px] text-indigo-300">
              <Sparkles className="h-3 w-3" />
              AI Checkout Assistant
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
        <span className="font-mono text-[11px]">
          Hydrated from public/flags.json
        </span>
        <span className="font-mono text-[11px] text-[#10B981]">
          0 CRASHES
        </span>
      </div>
    </div>
  );
}

export function SplitComparisonHero({
  simulateOutage,
  offlineFlags,
}: SplitComparisonHeroProps) {
  const [vulnerableResult, setVulnerableResult] =
    useState<SdkEvalResult | null>(null);
  const [shieldedResult, setShieldedResult] = useState<SdkEvalResult | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([
      initVulnerableFlagsmith(simulateOutage),
      initShieldedFlagsmith(simulateOutage, offlineFlags),
    ]).then(([vuln, shielded]) => {
      if (!active) return;
      setVulnerableResult(vuln);
      setShieldedResult(shielded);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [simulateOutage, offlineFlags]);

  const activeEndpoint = simulateOutage ? UNREACHABLE_API_URL : LIVE_API_URL;

  return (
    <section aria-labelledby="split-comparison-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="split-comparison-heading"
            className="text-sm font-semibold uppercase tracking-wider text-slate-300"
          >
            Live Outage Resilience Comparison
          </h2>
          <p className="text-xs text-slate-400">
            Active SDK endpoint:{" "}
            <code className="rounded bg-[#111827] px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
              {activeEndpoint}
            </code>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* LEFT CARD: Unprotected App */}
        <div
          className={`rounded-xl border p-5 transition-colors ${
            simulateOutage
              ? "border-[#EF4444]/50 bg-[#111827]"
              : "border-[#1F2937] bg-[#111827]"
          }`}
        >
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EF4444]/15 text-[#EF4444]">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Unprotected App (Before Shield)
                </h3>
                <p className="text-xs text-slate-400">
                  No <code className="font-mono">defaultFlags</code> · No local
                  cache
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                simulateOutage
                  ? "bg-[#EF4444]/20 text-red-300"
                  : "bg-slate-800 text-slate-300"
              }`}
            >
              {simulateOutage ? "CRASHED" : "VULNERABLE"}
            </span>
          </div>

          {loading || !vulnerableResult ? (
            <div className="h-36 animate-pulse rounded-lg border border-[#1F2937] bg-[#0B0F19]" />
          ) : (
            <DemoErrorBoundary
              resetKey={`${simulateOutage}-${vulnerableResult.latencyMs}`}
              apiUrl={vulnerableResult.apiUrl}
            >
              <VulnerableCheckoutView evalResult={vulnerableResult} />
            </DemoErrorBoundary>
          )}
        </div>

        {/* RIGHT CARD: Shielded App */}
        <div className="rounded-xl border border-[#10B981]/35 bg-[#111827] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#10B981]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Shielded App (After flag-offline-shield)
                </h3>
                <p className="text-xs text-slate-400">
                  Hydrated <code className="font-mono">defaultFlags</code> +{" "}
                  <code className="font-mono">cacheFlags: true</code>
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#10B981]/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              PROTECTED
            </span>
          </div>

          {loading || !shieldedResult ? (
            <div className="h-36 animate-pulse rounded-lg border border-[#1F2937] bg-[#0B0F19]" />
          ) : (
            <ShieldedCheckoutView evalResult={shieldedResult} />
          )}
        </div>
      </div>
    </section>
  );
}
