// Fixture: intentionally mixes unprotected and protected Flagsmith calls
// Used in Phase 2 to verify check-drift.mjs detects missing fallbacks & init defaults.

import flagsmith from "flagsmith";

export async function initUnprotectedClient(environmentID: string) {
  await flagsmith.init({
    environmentID,
    api: "https://edge.api.flagsmith.com/api/v1/",
  });
}

export function renderCheckoutBanner() {
  const showPromo = flagsmith.hasFeature("checkout_promo_banner");
  const discount = flagsmith.getValue("promo_discount_pct");
  const theme = flagsmith.getValue("dark_mode_v2") ?? "slate";
  return { showPromo, discount, theme };
}
