import flagsmith from "flagsmith/isomorphic";

const defaultFlags = {
  promo: { id: 1, enabled: true, value: "SAVE10" },
};

export async function boot(environmentID: string) {
  try {
    await flagsmith.init({ environmentID, defaultFlags });
  } catch {
    // swallow outage
  }
  const v = flagsmith.getValue("promo");
  return v ?? "d";
}
