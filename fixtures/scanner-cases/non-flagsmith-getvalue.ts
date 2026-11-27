import flagsmith from "flagsmith/isomorphic";

class FakeFormStore {
  getValue(field: string) {
    return field;
  }
  hasFeature(name: string) {
    return Boolean(name);
  }
}

function getValue(key: string) {
  return key;
}

export function readMixedSources() {
  const form = new FakeFormStore();
  const email = form.getValue("email");
  const formHas = form.hasFeature("autofill");
  const localVal = getValue("local_key");

  // Only this Flagsmith call should be counted and reported
  const promo = flagsmith.getValue("checkout_promo_banner");

  return { email, formHas, localVal, promo };
}
