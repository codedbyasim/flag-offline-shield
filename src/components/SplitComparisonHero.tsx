"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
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

const DEMO_BASE_PRICE_USD = 120;

interface SplitComparisonHeroProps {
  simulateOutage: boolean;
  onToggleOutage: (next: boolean) => void;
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
        "border-[#10B981]/50 bg-[#10B981]/15 text-emerald-200",
    },
    "offline-default": {
      label: `SDK: ${result.sdkSource}`,
      classes:
        "border-[#F59E0B]/60 bg-[#F59E0B]/15 text-amber-200",
    },
    cached: {
      label: `SDK: ${result.sdkSource}`,
      classes:
        "border-[#6366F1]/50 bg-[#6366F1]/15 text-indigo-200",
    },
    failed: {
      label: `SDK: ${result.sdkSource} (FAILED)`,
      classes:
        "border-[#EF4444]/60 bg-[#EF4444]/15 text-red-200",
    },
  };
  return map[result.source];
}

function getCardBorderClass(result: SdkEvalResult | null): string {
  if (!result) return "border-[#1F2937]";
  switch (result.source) {
    case "live":
      return "border-slate-700/80";
    case "offline-default":
    case "cached":
      return "border-[#10B981]/70";
    case "failed":
      return "border-[#EF4444]/70";
  }
}

function getOutcomeSummary(
  result: SdkEvalResult,
  flagCount: number
): {
  label: string;
  classes: string;
  icon: "live" | "offline" | "failed";
} {
  if (result.source === "failed" || (result.source !== "live" && flagCount === 0)) {
    return {
      label: "Flags unavailable",
      classes:
        "border-[#EF4444]/50 bg-[#EF4444]/15 text-red-200",
      icon: "failed",
    };
  }
  if (result.source === "offline-default") {
    return {
      label: "Still working from offline snapshot",
      classes:
        "border-[#10B981]/50 bg-[#10B981]/15 text-emerald-200",
      icon: "offline",
    };
  }
  if (result.source === "cached") {
    return {
      label: "Still working from local cache",
      classes:
        "border-[#10B981]/50 bg-[#10B981]/15 text-emerald-200",
      icon: "offline",
    };
  }
  return {
    label: "Served live",
    classes:
      "border-slate-700/80 bg-[#0B0F19] text-slate-200",
    icon: "live",
  };
}

function formatUsd(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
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

  const flagCount = Object.keys(evalResult.instance.getAllFlags() ?? {}).length;
  const outcome = getOutcomeSummary(evalResult, flagCount);

  const numericDiscount =
    typeof discountPct === "number"
      ? discountPct
      : typeof discountPct === "string" && discountPct.trim() !== ""
        ? Number(discountPct)
        : NaN;
  const hasValidDiscount =
    Number.isFinite(numericDiscount) &&
    numericDiscount > 0 &&
    numericDiscount <= 100;

  const finalPrice = hasValidDiscount
    ? Number((DEMO_BASE_PRICE_USD * (1 - numericDiscount / 100)).toFixed(2))
    : DEMO_BASE_PRICE_USD;
  const formattedFinalPrice = formatUsd(finalPrice);

  return (
    <div className="space-y-2.5">
      {/* Large Outcome Status Line */}
      <div
        className={`flex items-center gap-2 rounded-lg border px-3.5 py-2 text-base font-semibold ${outcome.classes}`}
      >
        {outcome.icon === "failed" && (
          <XCircle className="h-5 w-5 shrink-0 text-[#EF4444]" />
        )}
        {outcome.icon === "offline" && (
          <ShieldCheck className="h-5 w-5 shrink-0 text-[#10B981]" />
        )}
        {outcome.icon === "live" && (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-[#10B981]" />
        )}
        <span>{outcome.label}</span>
      </div>

      {/* Checkout Card Preview */}
      <div className="space-y-3 rounded-lg border border-[#1F2937] bg-[#0B0F19] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
              <ShoppingCart className="h-4 w-4 text-[#6366F1]" />
              Pro Annual Checkout
            </div>
            <div className="mt-0.5 text-[13px] text-slate-300">
              {formatUsd(DEMO_BASE_PRICE_USD)}/year base{" "}
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[13px] text-slate-200">
                demo price
              </span>
            </div>
          </div>

          <div className="flex items-baseline gap-2">
            {hasValidDiscount && (
              <span className="font-mono text-base font-medium text-slate-300/75 line-through">
                {formatUsd(DEMO_BASE_PRICE_USD)}
              </span>
            )}
            <span className="font-mono text-[32px] font-bold leading-none tracking-tight text-white">
              {formattedFinalPrice}
            </span>
            <span className="text-sm text-slate-300">/year</span>
          </div>
        </div>

        {/* Flag-driven Promo & AI Assistant Block */}
        {showPromo ? (
          <div className="rounded-md border border-[#6366F1]/40 bg-[#6366F1]/10 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-base font-bold text-indigo-200">
                <Tag className="h-4 w-4 text-[#6366F1]" />
                {promoValue !== null && promoValue !== undefined
                  ? String(promoValue)
                  : "Promo enabled (no value)"}
              </span>
              {aiAssist ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/50 bg-[#6366F1]/25 px-2.5 py-0.5 text-[13px] font-semibold text-indigo-100">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Checkout Assistant
                </span>
              ) : (
                <span className="font-mono text-[13px] text-slate-300">
                  ai_checkout_assistant: false
                </span>
              )}
            </div>
            <div className="mt-1.5 text-sm text-slate-200">
              Discount:{" "}
              <strong className="font-mono text-white">
                {discountPct !== null && discountPct !== undefined
                  ? `${String(discountPct)}%`
                  : "null"}
              </strong>
            </div>
          </div>
        ) : (
          <div className="rounded-md border border-[#EF4444]/60 bg-[#EF4444]/15 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-red-200">
                <XCircle className="h-4 w-4 shrink-0 text-[#EF4444]" />
                Promo banner unavailable
              </span>
              {aiAssist ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6366F1]/50 bg-[#6366F1]/25 px-2.5 py-0.5 text-[13px] font-semibold text-indigo-100">
                  <Sparkles className="h-3.5 w-3.5" />
                  AI Checkout Assistant
                </span>
              ) : (
                <span className="font-mono text-[13px] text-red-200/90">
                  ai_checkout_assistant: false
                </span>
              )}
            </div>
            <div className="mt-1.5 text-sm text-red-200">
              Discount:{" "}
              <strong className="font-mono text-white">
                {discountPct !== null && discountPct !== undefined
                  ? `${String(discountPct)}%`
                  : "null"}
              </strong>
            </div>
          </div>
        )}

        {/* Real SDK Error */}
        {evalResult.errorMessage && (
          <div
            className={`rounded-md border px-3 py-2 font-mono text-[13px] break-words ${
              evalResult.source === "failed"
                ? "border-[#EF4444]/60 bg-[#EF4444]/15 text-red-200"
                : "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-amber-200"
            }`}
          >
            SDK error: {evalResult.errorMessage}
          </div>
        )}

        {/* Visual Non-functional Checkout Preview Button */}
        <button
          type="button"
          disabled
          aria-disabled="true"
          className={`flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold ${
            evalResult.source === "failed"
              ? "border-[#EF4444]/40 bg-[#111827] text-slate-300"
              : "border-[#10B981]/50 bg-[#10B981]/15 text-emerald-100"
          }`}
        >
          <CreditCard className="h-4 w-4" />
          Pay {formattedFinalPrice}/year · Checkout Preview
        </button>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-slate-300">
          <span className="font-mono">
            source={evalResult.source} · sdkSource={evalResult.sdkSource}
          </span>
          <span className="font-mono">flags={flagCount}</span>
        </div>
      </div>
    </div>
  );
}

export function SplitComparisonHero({
  simulateOutage,
  onToggleOutage,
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2
            id="split-comparison-heading"
            className="text-lg font-semibold text-white"
          >
            Live Outage Resilience Comparison
          </h2>
          <p className="mt-0.5 text-sm text-slate-300">
            Turn on the outage and compare the same checkout with and without
            offline defaults.
          </p>
          <p className="mt-1 text-[13px] text-slate-300">
            Active SDK endpoint:{" "}
            <code className="rounded bg-[#111827] px-1.5 py-0.5 font-mono text-[13px] text-slate-200 break-all">
              {activeEndpoint}
            </code>
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={simulateOutage}
          onClick={() => onToggleOutage(!simulateOutage)}
          className={`group flex min-h-[44px] shrink-0 items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm font-semibold transition cursor-pointer ${
            simulateOutage
              ? "border-[#EF4444]/75 bg-[#EF4444]/20 text-red-100 hover:bg-[#EF4444]/30"
              : "border-[#6366F1]/55 bg-[#111827] text-white hover:border-[#6366F1] hover:bg-[#161F33]"
          }`}
        >
          <span>Simulate Flagsmith API Outage</span>
          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              simulateOutage ? "bg-[#EF4444]" : "bg-slate-600"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                simulateOutage ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* LEFT CARD: Unprotected App */}
        <div
          className={`rounded-xl border-2 bg-[#111827] p-4 transition-colors ${getCardBorderClass(
            vulnerableResult
          )}`}
        >
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-[240px] flex-1 items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EF4444]/15 text-[#EF4444]">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-white">
                  Unprotected App (No defaultFlags)
                </h3>
                <p className="text-[13px] text-slate-300">
                  No <code className="font-mono">defaultFlags</code> ·{" "}
                  <code className="font-mono">cacheFlags: false</code>
                </p>
              </div>
            </div>
            {vulnBadge && vulnerableResult && (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[13px] font-semibold ${vulnBadge.classes}`}
              >
                {vulnerableResult.source === "live" && (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {(vulnerableResult.source === "offline-default" ||
                  vulnerableResult.source === "cached") && (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                {vulnerableResult.source === "failed" && (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                {vulnBadge.label} · {vulnerableResult.latencyMs}ms
              </span>
            )}
          </div>

          {loading || !vulnerableResult ? (
            <div className="h-44 animate-pulse rounded-lg border border-[#1F2937] bg-[#0B0F19]" />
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
          className={`rounded-xl border-2 bg-[#111827] p-4 transition-colors ${getCardBorderClass(
            shieldedResult
          )}`}
        >
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-[240px] flex-1 items-start gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#10B981]/15 text-[#10B981]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-white">
                  Shielded App (Hydrated defaultFlags)
                </h3>
                <p className="text-[13px] text-slate-300">
                  <code className="font-mono">defaultFlags</code> from{" "}
                  <code className="font-mono">public/flags.json</code> + inline
                  fallbacks
                </p>
              </div>
            </div>
            {shieldBadge && shieldedResult && (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[13px] font-semibold ${shieldBadge.classes}`}
              >
                {shieldedResult.source === "live" && (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {(shieldedResult.source === "offline-default" ||
                  shieldedResult.source === "cached") && (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                {shieldedResult.source === "failed" && (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                {shieldBadge.label} · {shieldedResult.latencyMs}ms
              </span>
            )}
          </div>

          {loading || !shieldedResult ? (
            <div className="h-44 animate-pulse rounded-lg border border-[#1F2937] bg-[#0B0F19]" />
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
