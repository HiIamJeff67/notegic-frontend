import { useLocalPreferences } from "@packages/hooks/useLocalPreferences";
import { requiresCrossOriginIsolation } from "@packages/lib/browser/crossOriginIsolation";
import { useEffect } from "react";
import { cleanupLocalData } from "@/api/local/cleanup";
import { clearMaterialAttachmentCache } from "@/providers/MaterialAttachmentCacheProvider";

export const LocalDataMaintenanceProvider = () => {
  const { preferences, isReady } = useLocalPreferences();

  useEffect(() => {
    if (
      !isReady ||
      !requiresCrossOriginIsolation(
        window.location.pathname,
        import.meta.env.BASE_URL
      )
    )
      return;
    void cleanupLocalData(preferences.cleanupAfterDays).catch(error => {
      console.error("Failed to clean up local data.", error);
    });
    if (!preferences.cacheAttachments) {
      void clearMaterialAttachmentCache().catch(error => {
        console.error("Failed to clear material attachment cache.", error);
      });
    }
  }, [isReady, preferences.cacheAttachments, preferences.cleanupAfterDays]);

  return null;
};
