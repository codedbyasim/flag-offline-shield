import { createFlagsmithInstance } from "flagsmith/isomorphic";

export async function initUnprotected(environmentID: string) {
  const client = createFlagsmithInstance();
  await client.init({
    environmentID,
    api: "https://edge.api.flagsmith.com/api/v1/",
    cacheFlags: false,
  });
  return client;
}

export async function initProtected(environmentID: string) {
  const shielded = createFlagsmithInstance();
  const defaultFlags = {
    checkout_promo_banner: { id: 1, enabled: true, value: "FLASH20" },
  };
  await shielded.init({
    environmentID,
    api: "https://edge.api.flagsmith.com/api/v1/",
    defaultFlags,
  });
  return shielded;
}
