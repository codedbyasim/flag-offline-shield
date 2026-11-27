import flagsmith from "flagsmith/isomorphic";

export async function bootMultiline(environmentID: string) {
  await flagsmith.init(
    {
      environmentID,
      api: "https://edge.api.flagsmith.com/api/v1/",
    }
  );
}

export function readMultilineFlags() {
  const unprotectedBanner = flagsmith.getValue(
    "checkout_promo_banner"
  );

  const protectedDiscount =
    flagsmith.getValue(
      "promo_discount_pct"
    ) ?? 0;

  return { unprotectedBanner, protectedDiscount };
}
