import flagsmith from "flagsmith/isomorphic";

export function checkBooleanFeatures() {
  // All of these are valid boolean uses of hasFeature() — none should be reported as unprotected
  const standalone = flagsmith.hasFeature("checkout_promo_banner");
  const negated = !flagsmith.hasFeature("maintenance_mode");
  const shortCircuit = flagsmith.hasFeature("ai_checkout_assistant") && "AI ON";
  let branch = "off";
  if (flagsmith.hasFeature("promo_v2")) {
    branch = "on";
  }
  // When a boolean feature must fail open without defaultFlags, use Flagsmith's real option:
  const failOpen = flagsmith.hasFeature("critical_feature", { fallback: true });

  return { standalone, negated, shortCircuit, branch, failOpen };
}
