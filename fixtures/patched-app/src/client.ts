import { createFlagsmithInstance } from "flagsmith/isomorphic";
import type { IFlags } from "flagsmith/types";

export async function initPatchedClient(
  environmentID: string,
  defaultFlags: IFlags,
  api = "https://edge.api.flagsmith.com/api/v1/"
) {
  const client = createFlagsmithInstance();
  await client.init({
    environmentID,
    api,
    defaultFlags,
    cacheFlags: false,
  });
  return client;
}
