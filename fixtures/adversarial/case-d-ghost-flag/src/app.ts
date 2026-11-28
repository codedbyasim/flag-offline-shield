import { createFlagsmithInstance } from "flagsmith/isomorphic";

const defaultFlags = {
  promo: { id: 1, enabled: true, value: "SAVE10" },
};

export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    await client.init({ environmentID, defaultFlags });
  } catch {
    // swallow outage
  }
  return client.hasFeature("this_flag_does_not_exist_anywhere");
}
