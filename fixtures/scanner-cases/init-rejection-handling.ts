import { createFlagsmithInstance } from "flagsmith/isomorphic";

const defaultFlags = {
  checkout_promo_banner: { id: 1, enabled: true, value: "FLASH20" },
};

// 1. UNPROTECTED: awaited init() with defaultFlags but NO try/catch and NO .catch()
export async function awaitedWithoutHandling(environmentID: string) {
  const client = createFlagsmithInstance();
  await client.init({ environmentID, defaultFlags });
  return client;
}

// 2. UNPROTECTED: try/finally without a catch clause
export async function awaitedTryFinallyOnly(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    await client.init({ environmentID, defaultFlags });
  } finally {
    // finally does not catch rejections
  }
  return client;
}

// 3. UNPROTECTED: catch clause rethrows
export async function awaitedRethrowingCatch(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    await client.init({ environmentID, defaultFlags });
  } catch (err) {
    throw err;
  }
  return client;
}

// 4. UNPROTECTED: returned init() without .catch()
export function returnedWithoutCatch(environmentID: string) {
  const client = createFlagsmithInstance();
  return client.init({ environmentID, defaultFlags });
}

// 5. UNPROTECTED: returned init() inside sync try/catch (without await or .catch())
export function returnedInsideSyncTryCatch(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    return client.init({ environmentID, defaultFlags });
  } catch {
    return Promise.resolve();
  }
}

// 6. PROTECTED: awaited init() inside non-rethrowing try/catch
export async function awaitedWithTryCatch(environmentID: string) {
  const client = createFlagsmithInstance();
  try {
    await client.init({ environmentID, defaultFlags });
  } catch {
    // defaultFlags remain active
  }
  return client;
}

// 7. PROTECTED: awaited init() with .catch()
export async function awaitedWithDotCatch(environmentID: string) {
  const client = createFlagsmithInstance();
  await client.init({ environmentID, defaultFlags }).catch(() => {});
  return client;
}

// 8. PROTECTED: returned init() with .catch()
export function returnedWithDotCatch(environmentID: string) {
  const client = createFlagsmithInstance();
  return client.init({ environmentID, defaultFlags }).catch(() => {});
}
