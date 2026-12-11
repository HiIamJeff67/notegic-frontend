import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { requiresCrossOriginIsolation } from "@packages/lib/browser/crossOriginIsolation";
import {
  LocalStorage,
  LocalStorageKey,
} from "@packages/lib/storage/localStorage";
import { useEffect, useRef } from "react";
import { cleanupLocalData } from "@/api/local/cleanup";
import { localDB } from "@/api/local/db";
import { clearMaterialAttachmentCache } from "@/providers/MaterialAttachmentCacheProvider";

export const LocalDataMaintenanceProvider = () => {
  const { preferences, isReady } = useLocalPreferences();
  const cleanupInProgress = useRef(false);

  useEffect(() => {
    if (
      !isReady ||
      cleanupInProgress.current ||
      !requiresCrossOriginIsolation(
        window.location.pathname,
        import.meta.env.BASE_URL
      )
    )
      return;
    cleanupInProgress.current = true;
    void (async () => {
      try {
        const cleanedAt = import.meta.env.VITE_LOCAL_DATA_CLEANED_AT?.trim();
        const cleanedAtTimestamp = Date.parse(cleanedAt ?? "");
        const lastCleanedAt = LocalStorage.getItemByKey(
          LocalStorageKey.localDataCleanedAt
        );
        const lastCleanedAtTimestamp = Date.parse(lastCleanedAt ?? "");
        const cleanupIsNew =
          Number.isFinite(cleanedAtTimestamp) &&
          (!Number.isFinite(lastCleanedAtTimestamp) ||
            cleanedAtTimestamp > lastCleanedAtTimestamp);

        if (cleanupIsNew && localDB.isEnabled) {
          await localDB.ensureReady();
          await localDB.rebuild({
            type: "remote-cleanup",
            cleanedAt: new Date(cleanedAtTimestamp).toISOString(),
          });
          return;
        }

        await cleanupLocalData(preferences.cleanupAfterDays);
        if (!preferences.cacheAttachments) {
          await clearMaterialAttachmentCache();
        }
      } catch (error) {
        console.error("Failed to clean up local data.", error);
      } finally {
        cleanupInProgress.current = false;
      }
    })();
  }, [
    isReady,
    preferences.localVault,
    preferences.cacheAttachments,
    preferences.cleanupAfterDays,
  ]);

  return null;
};
