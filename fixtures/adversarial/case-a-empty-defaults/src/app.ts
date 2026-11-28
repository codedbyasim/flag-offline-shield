import { createFlagsmithInstance } from "flagsmith/isomorphic";

const nothing = {};

export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    await client.init({ environmentID, defaultFlags: nothing });
  } catch {
    // swallow outage
  }
  return client.getValue("promo") ?? "";
}
