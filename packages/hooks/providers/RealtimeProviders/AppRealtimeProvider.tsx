import type {
  RealtimeNotificationFrame,
  RealtimeResourceEventFrame,
  RealtimeRoutineTaskLifecycleFrame,
} from "@api/websocket";
import type { RealtimeClientOptions } from "@api/websocket/client";
import { useLocalPreferences } from "@hooks/useLocalPreferences";
import { useTranslation } from "@hooks/useTranslation";
import { useEffect, useRef } from "react";
import { useRealtimeConnection } from "@hooks/providers/RealtimeProviders/RealtimeConnectionProvider";

export function AppRealtimeProvider({
  children,
  userPublicId,
  onNotification,
  onResourceEvent,
  onReconnect,
  onError,
  onSyncError,
}: {
  children: React.ReactNode;
  userPublicId: string | null;
  onNotification?: (frame: RealtimeNotificationFrame) => void;
  onResourceEvent?: (frame: RealtimeResourceEventFrame) => void;
  onReconnect?: (connectionId: string) => void;
  onError?: RealtimeClientOptions["onError"];
  onSyncError?: (message: string) => void;
}) {
  const { client } = useRealtimeConnection();
  const { t } = useTranslation();
  const { preferences, canSendDesktopNotification } = useLocalPreferences();
  const preferencesRef = useRef(preferences);
  const canSendDesktopNotificationRef = useRef(canSendDesktopNotification);
  preferencesRef.current = preferences;
  canSendDesktopNotificationRef.current = canSendDesktopNotification;

  useEffect(() => {
    const unsubscribe = client.subscribe({
      onReconnect: connectionId => onReconnect?.(connectionId),
      onResourceEvent: frame => {
        onResourceEvent?.(frame);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("notegic:realtime-resource-event", {
              detail: frame,
            })
          );
        }
      },
      onNotification: frame => {
        onNotification?.(frame);
        if (
          typeof window === "undefined" ||
          typeof Notification === "undefined" ||
          !canSendDesktopNotificationRef.current(frame.priority)
        ) {
          return;
        }
        const title =
          typeof frame.payload.title === "string" &&
          frame.payload.title.trim().length > 0
            ? frame.payload.title
            : frame.templateKey;
        const body =
          typeof frame.payload.summary === "string" &&
          frame.payload.summary.trim().length > 0
            ? frame.payload.summary
            : typeof frame.payload.body === "string"
              ? frame.payload.body
              : "";
        try {
          new Notification(title, { body, tag: "notegic" });
        } catch {
          // Notification permission may change while the app is open.
        }
      },
      onRoutineTaskLifecycle: (frame: RealtimeRoutineTaskLifecycleFrame) => {
        if (typeof window === "undefined") return;
        if (
          frame.status === "running" &&
          preferencesRef.current.routineNudges &&
          canSendDesktopNotificationRef.current("normal")
        ) {
          try {
            new Notification(t("workspace.notifications.routineReminder"), {
              body: frame.purpose,
              tag: "notegic",
            });
          } catch {
            // Notification permission may change while the app is open.
          }
        }
        window.dispatchEvent(
          new CustomEvent("notegic:realtime-routine-task-lifecycle", {
            detail: frame,
          })
        );
      },
      onError: error => {
        onError?.(error);
        console.error("[Realtime]", error);
        if (preferencesRef.current.syncNotifications) {
          onSyncError?.(t("workspace.notifications.realtimeError"));
        }
      },
    });
    return unsubscribe;
  }, [
    client,
    onError,
    onNotification,
    onReconnect,
    onResourceEvent,
    onSyncError,
    t,
    userPublicId,
  ]);

  return children;
}
