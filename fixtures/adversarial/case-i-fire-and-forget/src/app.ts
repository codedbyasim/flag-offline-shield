import flagsmith from "flagsmith/isomorphic";

const defaultFlags = {
  promo: { id: 1, enabled: true, value: "SAVE10" },
};

export function boot(environmentID: string) {
  flagsmith.init({ environmentID, defaultFlags });
  return flagsmith.getValue("promo") ?? "";
}
