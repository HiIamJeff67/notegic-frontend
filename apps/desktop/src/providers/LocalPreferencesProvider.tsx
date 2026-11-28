import toast from "@packages/components/toast/toast";
import {
  LocalPreferencesContext,
  type PreferenceChangeListener,
} from "@packages/hooks/providers/LocalPreferencesProvider";
import { useTranslation } from "@packages/hooks/useTranslation";
import { tError } from "@packages/i18n/error";
import {
  LocalStorage,
  LocalStorageKey,
} from "@packages/lib/storage/localStorage";
import { isQuietHours } from "@packages/lib/time/timeString";
import { WebURLPathDictionary } from "@packages/lib/url/web";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import React, { useEffect, useState } from "react";

export type PreferencePage =
  | "appearance"
  | "editor"
  | "offline"
  | "privacy"
  | "browserPermissions"
  | "notifications"
  | "about";

export type Density = "comfortable" | "balanced" | "compact";
export type StartSurface = "dashboard" | "routines";
export type EditorWidth = "narrow" | "standard" | "wide";
export type NotificationPermissionState =
  | "default"
  | "granted"
  | "denied"
  | "unknown";

export type StorageEstimate = {
  quota: number;
  usage: number;
};

export type LocalPreferences =
  import("@packages/hooks/providers/LocalPreferencesProvider").LocalPreferences & {
    zoomFactor: number;
  };

type UpdatePreference =
  import("@packages/hooks/providers/LocalPreferencesProvider").LocalPreferencesContextValue["updatePreference"] &
    ((key: "zoomFactor", value: number) => void);

export type LocalPreferencesContextValue = {
  preferences: LocalPreferences;
  startPath: string;
  updatePreference: UpdatePreference;
  subscribePreferenceChanges: (
    listener: PreferenceChangeListener
  ) => () => void;
  resetPreferences: () => void;
  copyPreferences: () => Promise<void>;
  clipboardState: "idle" | "copied" | "failed";
  storageEstimate: StorageEstimate | null;
  storageUsagePercent: number;
  notificationPermission: NotificationPermissionState;
  canSendDesktopNotification: (
    priority: "low" | "normal" | "high" | "critical"
  ) => boolean;
  requestNotificationPermission: () => Promise<void>;
  isReady: boolean;
};

export const MaxSidebarHoverDelay = 3000;
export const SidebarHoverDelayStep = 250;

export const defaultLocalPreferences: LocalPreferences = {
  zoomFactor: 1,
  density: "balanced",
  reduceMotion: false,
  tactileFeedback: true,
  sidebarHoverDelay: 250,
  startSurface: "dashboard",
  editorWidth: "standard",
  manualDashboardWidth: false,
  dashboardWidthFrameCount: 4,
  editorFontSize: 15,
  lineWrap: true,
  spellcheck: true,
  quickInsert: true,
  blockDragHandle: true,
  localVault: true,
  offlineQueue: true,
  cacheAttachments: false,
  cleanupAfterDays: 30,
  privatePreviews: false,
  clipboardGuard: false,
  clipboardGuardPatterns: [],
  desktopNotifications: false,
  routineNudges: true,
  syncNotifications: true,
  quietMode: true,
  quietModeStart: "22:00",
  quietModeEnd: "08:00",
};

const localPreferenceStorageKeys = [
  "tactileFeedback",
  "sidebarHoverDelay",
  "editorWidth",
  "manualDashboardWidth",
  "dashboardWidthFrameCount",
  "editorFontSize",
  "spellcheck",
  "blockDragHandle",
  "localVault",
  "offlineQueue",
  "cacheAttachments",
  "cleanupAfterDays",
  "clipboardGuard",
  "clipboardGuardPatterns",
  "desktopNotifications",
] as const satisfies ReadonlyArray<keyof LocalPreferences>;

const getLocalPreferenceStorageValue = (
  preferences: Partial<LocalPreferences>,
  persistAll: boolean
): Partial<LocalPreferences> => {
  const value: Partial<LocalPreferences> = {};
  const keys = persistAll
    ? (Object.keys(defaultLocalPreferences) as (keyof LocalPreferences)[])
    : localPreferenceStorageKeys;

  for (const key of keys) {
    if (preferences[key] !== undefined) {
      Object.assign(value, { [key]: preferences[key] });
    }
  }

  return value;
};

export const LocalPreferencesProvider = ({
  children,
  persistAll = true,
}: {
  children: React.ReactNode;
  persistAll?: boolean;
}) => {
  const { t } = useTranslation();
  const [preferences, setPreferences] = useState<LocalPreferences>(
    defaultLocalPreferences
  );
  const [isReady, setIsReady] = useState(false);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>("unknown");
  const [storageEstimate, setStorageEstimate] =
    useState<StorageEstimate | null>(null);
  const [clipboardState, setClipboardState] = useState<
    "idle" | "copied" | "failed"
  >("idle");
  const preferenceChangeListeners = React.useRef<Set<PreferenceChangeListener>>(
    new Set()
  );

  useEffect(() => {
    const saved =
      LocalStorage.getItemByKey(LocalStorageKey.desktopPreferences) ??
      LocalStorage.getItemByKey(LocalStorageKey.localPreferences);

    if (saved && typeof saved === "object" && !Array.isArray(saved)) {
      const savedPreferences = saved as Partial<LocalPreferences>;
      const storedLocalPreferences = getLocalPreferenceStorageValue(
        savedPreferences,
        persistAll
      );
      setPreferences({
        ...defaultLocalPreferences,
        ...storedLocalPreferences,
        zoomFactor:
          typeof storedLocalPreferences.zoomFactor === "number" &&
          Number.isFinite(storedLocalPreferences.zoomFactor) &&
          storedLocalPreferences.zoomFactor >= 0.5 &&
          storedLocalPreferences.zoomFactor <= 2
            ? storedLocalPreferences.zoomFactor
            : 1,
        sidebarHoverDelay:
          typeof storedLocalPreferences.sidebarHoverDelay === "number" &&
          Number.isInteger(storedLocalPreferences.sidebarHoverDelay) &&
          storedLocalPreferences.sidebarHoverDelay >= 0 &&
          storedLocalPreferences.sidebarHoverDelay <= MaxSidebarHoverDelay &&
          storedLocalPreferences.sidebarHoverDelay % SidebarHoverDelayStep === 0
            ? storedLocalPreferences.sidebarHoverDelay
            : defaultLocalPreferences.sidebarHoverDelay,
        manualDashboardWidth:
          storedLocalPreferences.manualDashboardWidth === true,
        dashboardWidthFrameCount:
          typeof storedLocalPreferences.dashboardWidthFrameCount === "number" &&
          storedLocalPreferences.dashboardWidthFrameCount >= 4 &&
          storedLocalPreferences.dashboardWidthFrameCount <= 16 &&
          (storedLocalPreferences.dashboardWidthFrameCount - 4) % 2 === 0
            ? storedLocalPreferences.dashboardWidthFrameCount
            : defaultLocalPreferences.dashboardWidthFrameCount,
      });
    }

    setNotificationPermission(
      typeof window !== "undefined" && "Notification" in window
        ? Notification.permission
        : "unknown"
    );

    if (typeof navigator !== "undefined" && navigator.storage?.estimate) {
      navigator.storage.estimate().then(estimate => {
        setStorageEstimate({
          quota: estimate.quota ?? 0,
          usage: estimate.usage ?? 0,
        });
      });
    } else {
      setStorageEstimate(null);
    }

    setIsReady(true);
  }, [persistAll]);

  useEffect(() => {
    if (!isReady) return;

    LocalStorage.setItem(
      LocalStorageKey.desktopPreferences,
      getLocalPreferenceStorageValue(preferences, persistAll)
    );
  }, [isReady, preferences, persistAll]);

  useEffect(() => {
    const root = document.documentElement;

    root.dataset.density = preferences.density;
    root.dataset.reduceMotion = String(preferences.reduceMotion);

    const handlePointerUp = (event: PointerEvent) => {
      const target = event.target;

      if (!(target instanceof Element)) return;

      if (!target.closest("button, a, [role='button'], input, select")) {
        return;
      }

      navigator.vibrate(8);
    };

    if (
      preferences.tactileFeedback &&
      typeof navigator !== "undefined" &&
      typeof navigator.vibrate === "function"
    ) {
      document.addEventListener("pointerup", handlePointerUp, {
        passive: true,
      });
    }

    return () => {
      delete root.dataset.density;
      delete root.dataset.reduceMotion;
      document.removeEventListener("pointerup", handlePointerUp);
    };
  }, [
    preferences.density,
    preferences.reduceMotion,
    preferences.tactileFeedback,
  ]);

  const updatePreference: UpdatePreference = React.useCallback(
    (
      key: keyof LocalPreferences,
      value: LocalPreferences[keyof LocalPreferences]
    ) => {
      setPreferences(prev =>
        Object.is(prev[key], value)
          ? prev
          : {
              ...prev,
              [key]: value,
            }
      );

      if (key !== "zoomFactor") {
        preferenceChangeListeners.current.forEach(listener =>
          listener(key, value)
        );
      }
    },
    []
  );

  const subscribePreferenceChanges = React.useCallback(
    (listener: PreferenceChangeListener) => {
      preferenceChangeListeners.current.add(listener);

      return () => {
        preferenceChangeListeners.current.delete(listener);
      };
    },
    []
  );

  const resetPreferences = () => {
    setPreferences(defaultLocalPreferences);
    setClipboardState("idle");
  };

  const copyPreferences = async () => {
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard) {
        throw new Error("Clipboard is not available.");
      }

      await navigator.clipboard.writeText(JSON.stringify(preferences, null, 2));
      setClipboardState("copied");
    } catch {
      setClipboardState("failed");
    }

    window.setTimeout(() => setClipboardState("idle"), 1400);
  };

  const canSendDesktopNotification: LocalPreferencesContextValue["canSendDesktopNotification"] =
    priority =>
      preferences.desktopNotifications &&
      notificationPermission === "granted" &&
      (!preferences.quietMode ||
        priority === "critical" ||
        !isQuietHours(
          new Date(),
          preferences.quietModeStart,
          preferences.quietModeEnd
        ));

  const requestNotificationPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotificationPermission("unknown");

      return;
    }

    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);

    if (permission === "granted") {
      updatePreference("desktopNotifications", true);
    }
  };

  useEffect(() => {
    if (!isReady || !isTauri()) return;

    void getCurrentWebview()
      .setZoom(preferences.zoomFactor)
      .catch(error => toast.error(tError(error, t)));
  }, [isReady, preferences.zoomFactor, t]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;

      if (!["+", "=", "-", "0"].includes(event.key)) return;

      event.preventDefault();

      setPreferences(current => ({
        ...current,
        zoomFactor:
          event.key === "0"
            ? 1
            : Math.min(
                2,
                Math.max(
                  0.5,
                  Math.round(
                    (current.zoomFactor + (event.key === "-" ? -0.1 : 0.1)) * 10
                  ) / 10
                )
              ),
      }));
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const storageUsagePercent =
    storageEstimate && storageEstimate.quota > 0
      ? Math.min(
          100,
          Math.round((storageEstimate.usage / storageEstimate.quota) * 100)
        )
      : 0;

  return (
    <LocalPreferencesContext.Provider
      value={{
        preferences,
        startPath:
          preferences.startSurface === "routines"
            ? WebURLPathDictionary.app.routines._
            : WebURLPathDictionary.app.dashboard._,
        updatePreference,
        subscribePreferenceChanges,
        resetPreferences,
        copyPreferences,
        clipboardState,
        storageEstimate,
        storageUsagePercent,
        notificationPermission,
        canSendDesktopNotification,
        requestNotificationPermission,
        isReady,
      }}
    >
      {children}
    </LocalPreferencesContext.Provider>
  );
};
