import { useFlags } from "flagsmith/react";

export function DestructuredUseFlags() {
  // Second arg ["user_tier"] is traits, NOT a fallback
  const { checkout_promo_banner, promo_discount_pct } = useFlags(
    ["checkout_promo_banner", "promo_discount_pct"],
    ["user_tier"]
  );

  // Unprotected read
  const banner = checkout_promo_banner.value;
  // Protected read
  const discount = promo_discount_pct?.value ?? 0;

  return { banner, discount };
}

export function ObjectUseFlags() {
  const flags = useFlags(["ai_checkout_assistant", "safe_theme"]);

  // Unprotected read
  const aiEnabled = flags.ai_checkout_assistant.enabled;
  // Protected read
  const theme = flags.safe_theme?.value ?? "dark";

  return { aiEnabled, theme };
}
