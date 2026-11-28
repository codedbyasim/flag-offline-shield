import { createFlagsmithInstance } from "flagsmith/isomorphic";

export async function initUnprotected(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    await client.init({
      environmentID,
      api: "https://edge.api.flagsmith.com/api/v1/",
      cacheFlags: false,
    });
  } catch {
    // Still missing defaultFlags
  }
  return client;
}

export async function initProtected(environmentID: string) {
  const shielded = createFlagsmithInstance();
  const defaultFlags = {
    checkout_promo_banner: { id: 1, enabled: true, value: "FLASH20" },
  };
  try {
    await shielded.init({
      environmentID,
      api: "https://edge.api.flagsmith.com/api/v1/",
      defaultFlags,
    });
  } catch {
    // Handles network rejection while keeping defaultFlags active
  }
  return shielded;
}
