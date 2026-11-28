import { createFlagsmithInstance } from "flagsmith/isomorphic";

const defaultFlags = {
  promo: { id: 1, enabled: true, value: "SAVE10" },
};

export async function boot(environmentID: string) {
  const c = createFlagsmithInstance();
  try {
    await c.init({ environmentID, defaultFlags });
  } catch {
    // swallow outage
  }
  return (c.getValue("promo") as string).toUpperCase();
}
