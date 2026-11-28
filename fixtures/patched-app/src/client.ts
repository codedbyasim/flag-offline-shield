import { createFlagsmithInstance } from "flagsmith/isomorphic";
import type { IFlags } from "flagsmith/types";
import snapshot from "../../../public/flags.json";

interface SnapshotFlagEntry {
  id?: number;
  enabled: boolean;
  value: string | number | boolean | null;
}

function buildDefaultFlags(flagsMap: Record<string, SnapshotFlagEntry>): IFlags {
  const defaultFlags: IFlags = {};
  let idx = 1;
  for (const [key, entry] of Object.entries(flagsMap)) {
    defaultFlags[key] = {
      id: typeof entry.id === "number" ? entry.id : idx,
      enabled: Boolean(entry.enabled),
      value: entry.value ?? null,
    };
    idx += 1;
  }
  return defaultFlags;
}

export async function initPatchedClient(
  environmentID: string,
  api = "https://edge.api.flagsmith.com/api/v1/"
) {
  const client = createFlagsmithInstance();
  try {
    await client.init({
      environmentID,
      api,
      defaultFlags: buildDefaultFlags(snapshot.flags),
      cacheFlags: false,
    });
  } catch {
    // flagsmith/isomorphic rejects init() on network failure even with defaultFlags;
    // swallowing here lets the client resolve and serve defaultFlags.
  }
  return client;
}

export async function getPatchedCheckoutFlags(
  environmentID: string,
  api = "https://edge.api.flagsmith.com/api/v1/"
) {
  const client = await initPatchedClient(environmentID, api);
  return {
    sdkSource: client.loadingState?.source ?? "NONE",
    showPromoBanner: client.hasFeature("checkout_promo_banner"),
    promoBanner: client.getValue("checkout_promo_banner") ?? "",
    discountPct: client.getValue("promo_discount_pct") ?? 0,
    aiAssistant: client.hasFeature("ai_checkout_assistant"),
  };
}
