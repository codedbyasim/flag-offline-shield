import { createFlagsmithInstance } from "flagsmith/isomorphic";

export async function boot(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    await client.init({
      environmentID,
      defaultFlags: {
        totally_unrelated: { id: 1, enabled: true, value: "X" },
      },
    });
  } catch {
    // swallow outage
  }
  return client.getValue("promo") ?? "";
}
