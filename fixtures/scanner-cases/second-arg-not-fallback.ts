import flagsmith from "flagsmith/isomorphic";

export function readWithSecondArgs() {
  // None of these second arguments are fallbacks — all 5 must be flagged as unprotected
  const parsedJson = flagsmith.getValue("json_config", { json: true });
  const skippedAnalytics = flagsmith.getValue("promo_banner", { skipAnalytics: true });
  const deprecatedBoolArg = flagsmith.getValue("discount_pct", true);
  const featureSkipArg = flagsmith.hasFeature("ai_assistant", true);
  // Variable name containing "default" must NOT suppress detection
  const defaultBanner = flagsmith.getValue("named_default_var");

  // These two ARE genuinely protected
  const safeNullish = flagsmith.getValue("safe_json", { json: true }) ?? {};
  const safeExplicitOption = flagsmith.getValue("safe_option", {
    json: true,
    fallback: { enabled: false },
  });

  return {
    parsedJson,
    skippedAnalytics,
    deprecatedBoolArg,
    featureSkipArg,
    defaultBanner,
    safeNullish,
    safeExplicitOption,
  };
}
