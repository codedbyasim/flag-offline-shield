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
  XCircle,
} from "lucide-react";
import {
  initShieldedFlagsmith,
  initVulnerableFlagsmith,
  LIVE_API_URL,
  UNREACHABLE_API_URL,
  type EvalSource,
  type SdkEvalResult,
} from "@/lib/flagsmith-clients";
import type { OfflineFlagEntry } from "@/lib/types";
import { DemoErrorBoundary } from "./DemoErrorBoundary";

interface SplitComparisonHeroProps {
  simulateOutage: boolean;
  offlineFlags: Record<string, OfflineFlagEntry>;
  onUnprotectedStateChange?: (state: {
    loading: boolean;
    result: SdkEvalResult | null;
  }) => void;
}

function getSourceBadge(result: SdkEvalResult): {
  label: string;
  classes: string;
} {
  const map: Record<EvalSource, { label: string; classes: string }> = {
    live: {
      label: `SDK: ${result.sdkSource}`,
      classes:
        "border-[#10B981]/40 bg-[#10B981]/15 text-emerald-300",
    },
    "offline-default": {
      label: `SDK: ${result.sdkSource}`,
      classes:
        "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-amber-300",
    },
    cached: {
      label: `SDK: ${result.sdkSource}`,
      classes:
        "border-[#6366F1]/40 bg-[#6366F1]/15 text-indigo-300",
    },
    failed: {
      label: `SDK: ${result.sdkSource} (FAILED)`,
      classes:
        "border-[#EF4444]/40 bg-[#EF4444]/15 text-red-300",
    },
  };
  return map[result.source];
}

function getCardBorderClass(result: SdkEvalResult | null): string {
  if (!result) return "border-[#1F2937]";
  switch (result.source) {
    case "live":
      return "border-[#10B981]/35";
    case "offline-default":
    case "cached":
      return "border-[#F59E0B]/40";
    case "failed":
      return "border-[#EF4444]/50";
  }
}

interface CheckoutPromoViewProps {
  evalResult: SdkEvalResult;
  useInlineFallbacks: boolean;
}

/**
 * Shared checkout promo component rendered by BOTH cards.
 * The ONLY differences between the two cards are:
 *   1. Whether the SDK instance was initialized with `defaultFlags` from `public/flags.json`
 *   2. Whether neutral inline fallbacks are applied on flag reads (`useInlineFallbacks`)
 */
function CheckoutPromoView({
  evalResult,
  useInlineFallbacks,
}: CheckoutPromoViewProps) {
  // hasFeature() always returns a boolean (false when missing); pass `{ fallback: true }`
  // only if you explicitly want a feature to fail open without defaultFlags.
  const showPromo = evalResult.instance.hasFeature("checkout_promo_banner");

  const promoValue = useInlineFallbacks
    ? (evalResult.instance.getValue("checkout_promo_banner") ?? "Standard Pricing")
    : evalResult.instance.getValue("checkout_promo_banner");

  const discountPct = useInlineFallbacks
    ? (evalResult.instance.getValue("promo_discount_pct") ?? 0)
    : evalResult.instance.getValue("promo_discount_pct");

  const aiAssist = evalResult.instance.hasFeature("ai_checkout_assistant");

  const badge = getSourceBadge(evalResult);

  return (
    <div className="space-y-3 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-200">
          <ShoppingCart className="h-3.5 w-3.5 text-[#6366F1]" />
          Pro Annual Checkout
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${badge.classes}`}
        >
          {evalResult.source === "live" && (
            <CheckCircle2 className="h-3 w-3" />
          )}
          {(evalResult.source === "offline-default" ||
            evalResult.source === "cached") && (
            <AlertTriangle className="h-3 w-3" />
          )}
          {evalResult.source === "failed" && <XCircle className="h-3 w-3" />}
          {badge.label} ({evalResult.latencyMs}ms)
        </span>
      </div>

      <div className="rounded-md border border-[#1F2937] bg-[#111827] p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
          <Tag className="h-3.5 w-3.5" />
          {showPromo
            ? promoValue !== null && promoValue !== undefined
              ? String(promoValue)
              : "Promo enabled (no value)"
            : "Promo banner unavailable"}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-300">
          <span>
            Discount:{" "}
            <strong className="font-mono text-white">
              {discountPct !== null && discountPct !== undefined
                ? `${String(discountPct)}%`
                : "null"}
            </strong>
          </span>
          {aiAssist ? (
            <span className="inline-flex items-center gap-1 rounded bg-[#6366F1]/20 px-1.5 py-0.5 text-[11px] text-indigo-300">
              <Sparkles className="h-3 w-3" />
              AI Checkout Assistant
            </span>
          ) : (
            <span className="font-mono text-[11px] text-slate-500">
              ai_checkout_assistant: false
            </span>
          )}
        </div>
      </div>

      {evalResult.errorMessage && (
        <div className="rounded-md border border-[#1F2937] bg-[#111827] px-3 py-2 font-mono text-[11px] text-slate-400 break-words">
          SDK error: {evalResult.errorMessage}
        </div>
      )}

      <div className="flex items-center justify-between pt-1 text-xs text-slate-400">
        <span className="font-mono text-[11px]">
          source={evalResult.source} · sdkSource={evalResult.sdkSource}
        </span>
        <span className="font-mono text-[11px] text-slate-300">
          flags={Object.keys(evalResult.instance.getAllFlags() ?? {}).length}
        </span>
      </div>
    </div>
  );
}

export function SplitComparisonHero({
  simulateOutage,
  offlineFlags,
  onUnprotectedStateChange,
}: SplitComparisonHeroProps) {
  const [vulnerableResult, setVulnerableResult] =
    useState<SdkEvalResult | null>(null);
  const [shieldedResult, setShieldedResult] = useState<SdkEvalResult | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  const activeEndpoint = simulateOutage ? UNREACHABLE_API_URL : LIVE_API_URL;

  useEffect(() => {
    let active = true;
    setLoading(true);
    onUnprotectedStateChange?.({ loading: true, result: null });

    Promise.all([
      initVulnerableFlagsmith(activeEndpoint),
      initShieldedFlagsmith(activeEndpoint, offlineFlags),
    ]).then(([vuln, shielded]) => {
      if (!active) return;
      setVulnerableResult(vuln);
      setShieldedResult(shielded);
      setLoading(false);
      onUnprotectedStateChange?.({ loading: false, result: vuln });
    });

    return () => {
      active = false;
    };
  }, [activeEndpoint, offlineFlags, onUnprotectedStateChange]);

  const vulnBadge = vulnerableResult ? getSourceBadge(vulnerableResult) : null;
  const shieldBadge = shieldedResult ? getSourceBadge(shieldedResult) : null;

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
          className={`rounded-xl border bg-[#111827] p-5 transition-colors ${getCardBorderClass(
            vulnerableResult
          )}`}
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EF4444]/15 text-[#EF4444]">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Unprotected App (No defaultFlags)
                </h3>
                <p className="text-xs text-slate-400">
                  No <code className="font-mono">defaultFlags</code> ·{" "}
                  <code className="font-mono">cacheFlags: false</code>
                </p>
              </div>
            </div>
            {vulnBadge && (
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${vulnBadge.classes}`}
              >
                {vulnBadge.label}
              </span>
            )}
          </div>

          {loading || !vulnerableResult ? (
            <div className="h-36 animate-pulse rounded-lg border border-[#1F2937] bg-[#0B0F19]" />
          ) : (
            <DemoErrorBoundary
              resetKey={`vuln-${activeEndpoint}-${vulnerableResult.latencyMs}`}
              apiUrl={vulnerableResult.apiUrl}
            >
              <CheckoutPromoView
                evalResult={vulnerableResult}
                useInlineFallbacks={false}
              />
            </DemoErrorBoundary>
          )}
        </div>

        {/* RIGHT CARD: Shielded App */}
        <div
          className={`rounded-xl border bg-[#111827] p-5 transition-colors ${getCardBorderClass(
            shieldedResult
          )}`}
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#10B981]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Shielded App (Hydrated defaultFlags)
                </h3>
                <p className="text-xs text-slate-400">
                  <code className="font-mono">defaultFlags</code> from{" "}
                  <code className="font-mono">public/flags.json</code> + inline
                  fallbacks
                </p>
              </div>
            </div>
            {shieldBadge && (
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${shieldBadge.classes}`}
              >
                {shieldBadge.label}
              </span>
            )}
          </div>

          {loading || !shieldedResult ? (
            <div className="h-36 animate-pulse rounded-lg border border-[#1F2937] bg-[#0B0F19]" />
          ) : (
            <DemoErrorBoundary
              resetKey={`shield-${activeEndpoint}-${shieldedResult.latencyMs}`}
              apiUrl={shieldedResult.apiUrl}
            >
              <CheckoutPromoView
                evalResult={shieldedResult}
                useInlineFallbacks={true}
              />
            </DemoErrorBoundary>
          )}
        </div>
      </div>
    </section>
  );
}
