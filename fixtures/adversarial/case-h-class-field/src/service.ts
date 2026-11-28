import { createFlagsmithInstance } from "flagsmith/isomorphic";

export class S {
  private client = createFlagsmithInstance();

  async boot(environmentID: string) {
    await this.client.init({ environmentID });
    return this.client.getValue("promo");
  }
}
