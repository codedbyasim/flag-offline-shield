import React from "react";
import flagsmith from "flagsmith/isomorphic";
import { FlagsmithProvider } from "flagsmith/react";

const defaultFlags = {
  checkout_promo_banner: { id: 1, enabled: true, value: "FLASH20" },
};

export function UnprotectedProvider({ children }: { children: React.ReactNode }) {
  return (
    <FlagsmithProvider
      flagsmith={flagsmith}
      options={{
        environmentID: "env-key",
      }}
    >
      {children}
    </FlagsmithProvider>
  );
}

export function ProtectedWithServerState({
  children,
  serverState,
}: {
  children: React.ReactNode;
  serverState: { api: string; flags: typeof defaultFlags };
}) {
  return (
    <FlagsmithProvider
      flagsmith={flagsmith}
      serverState={serverState}
    >
      {children}
    </FlagsmithProvider>
  );
}

export function ProtectedWithDefaultFlags({ children }: { children: React.ReactNode }) {
  return (
    <FlagsmithProvider
      flagsmith={flagsmith}
      options={{
        environmentID: "env-key",
        defaultFlags,
      }}
    >
      {children}
    </FlagsmithProvider>
  );
}
