import { createFlagsmithInstance } from "flagsmith/isomorphic";
import type { IFlags } from "flagsmith/types";

export async function initPatchedClient(
  environmentID: string,
  defaultFlags: IFlags,
  api = "https://edge.api.flagsmith.com/api/v1/"
) {
  const client = createFlagsmithInstance();
  try {
    await client.init({
      environmentID,
      api,
      defaultFlags,
      cacheFlags: false,
    });
  } catch {
    // flagsmith/isomorphic rejects init() on network failure even with defaultFlags;
    // swallowing here lets the client resolve and serve defaultFlags.
  }
  return client;
}
