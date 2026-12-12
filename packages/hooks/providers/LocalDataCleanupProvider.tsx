import type { Client } from "@api/local/client";
import { type RecoverableLocalDB, RecoveryManager } from "@api/local/recovery";
import { LocalStorage, LocalStorageKey } from "@lib/storage/localStorage";
import { createContext, type ReactNode, useMemo } from "react";

type LocalDataCleanupValue = {
  openCleanupRecovery: (
    client: Pick<Client, "select">,
    localDB: Pick<RecoverableLocalDB, "ensureReady" | "transitionDiagnostics">
  ) => Promise<boolean>;
  recordCleanup: () => boolean;
};

export const LocalDataCleanupContext = createContext<
  LocalDataCleanupValue | undefined
>(undefined);

export const LocalDataCleanupProvider = ({
  cleanedAt,
  children,
}: {
  cleanedAt: string | undefined;
  children: ReactNode;
}) => {
  const value = useMemo<LocalDataCleanupValue>(() => {
    const cleanedAtTime = Date.parse(cleanedAt?.trim() ?? "");
    const recordCleanup = () =>
      !Number.isFinite(cleanedAtTime) ||
      LocalStorage.setItem(
        LocalStorageKey.localDataCleanedAt,
        new Date(cleanedAtTime).toISOString()
      );

    return {
      openCleanupRecovery: async (client, localDB) => {
        const recordedAt = Date.parse(
          LocalStorage.getItemByKey(LocalStorageKey.localDataCleanedAt) ?? ""
        );
        if (
          !Number.isFinite(cleanedAtTime) ||
          (Number.isFinite(recordedAt) && recordedAt >= cleanedAtTime)
        )
          return false;

        await localDB.ensureReady?.();
        if (await RecoveryManager.openRemoteCleanupRecovery(client, localDB))
          return true;
        recordCleanup();
        return false;
      },
      recordCleanup,
    };
  }, [cleanedAt]);

  return (
    <LocalDataCleanupContext.Provider value={value}>
      {children}
    </LocalDataCleanupContext.Provider>
  );
};
