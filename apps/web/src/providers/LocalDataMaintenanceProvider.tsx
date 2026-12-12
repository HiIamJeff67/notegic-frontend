import { useLocalDataCleanup } from "@packages/hooks/useLocalDataCleanup";
import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { requiresCrossOriginIsolation } from "@packages/lib/browser/crossOriginIsolation";
import { useEffect, useRef } from "react";
import { cleanupLocalData } from "@/api/local/cleanup";
import { localDB } from "@/api/local/db";
import { clearMaterialAttachmentCache } from "@/providers/MaterialAttachmentCacheProvider";

export const LocalDataMaintenanceProvider = () => {
  const { preferences, isReady } = useLocalPreferences();
  const { openCleanupRecovery } = useLocalDataCleanup();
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
        if (localDB.isEnabled && (await openCleanupRecovery(localDB, localDB)))
          return;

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
    openCleanupRecovery,
    preferences.localVault,
    preferences.cacheAttachments,
    preferences.cleanupAfterDays,
  ]);

  return null;
};
