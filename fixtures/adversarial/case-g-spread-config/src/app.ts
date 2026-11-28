import { createFlagsmithInstance } from "flagsmith/isomorphic";

const base = {
  defaultFlags: {
    promo: { id: 1, enabled: true, value: "SAVE10" },
  },
};

export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    await client.init({ ...base, environmentID });
  } catch {
    // swallow outage
  }
  return client.getValue("promo") ?? "";
}
