import type { ListNotificationsResponse } from "@packages/api/interfaces/notification.interface";
import type { Notification as NotificationRecord } from "@packages/api/interfaces/types/notification.type";
import { getQueryClient } from "@packages/api/queryClient";
import { queryKeys } from "@packages/api/queryKeys";
import type {
  RealtimeNotificationFrame,
  RealtimeResourceEventFrame,
} from "@packages/api/websocket";
import { AppRealtimeProvider as SharedAppRealtimeProvider } from "@packages/hooks/providers/RealtimeProviders/AppRealtimeProvider";
import toast from "@packages/components/toast/toast";
import type { InfiniteData } from "@tanstack/react-query";
import { useCallback } from "react";

const mergeRealtimeNotificationIntoCache = (
  userPublicId: string,
  frame: RealtimeNotificationFrame
) => {
  const notification: NotificationRecord = {
    id: frame.notificationId,
    recipientUserPublicId: userPublicId,
    type: frame.notificationType,
    priority: frame.priority,
    templateKey: frame.templateKey,
    templateVersion: frame.templateVersion,
    payload: frame.payload,
    createdAt: new Date(frame.createdAt),
    readAt: null,
    deletedAt: null,
    expiresAt: frame.expiresAt ? new Date(frame.expiresAt) : null,
  };
  const queryClient = getQueryClient();
  queryClient.setQueryData<InfiniteData<ListNotificationsResponse>>(
    queryKeys.notification.list(),
    current => {
      if (!current || current.pages.length === 0) return current;
      if (
        current.pages.some(page =>
          page.data.searchEdges.some(edge => edge.node.id === notification.id)
        )
      ) {
        return current;
      }
      const [firstPage, ...restPages] = current.pages;
      return {
        ...current,
        pages: [
          {
            ...firstPage,
            data: {
              ...firstPage.data,
              searchEdges: [
                { encodedSearchCursor: notification.id, node: notification },
                ...firstPage.data.searchEdges,
              ],
            },
          },
          ...restPages,
        ],
      };
    }
  );
  void queryClient.invalidateQueries({
    queryKey: queryKeys.notification.unreadCount(),
  });
};

export function AppRealtimeProvider({
  children,
  userPublicId,
}: {
  children: React.ReactNode;
  userPublicId: string;
}) {
  const queryClient = getQueryClient();
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ refetchType: "active" });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.notification.list(),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.notification.unreadCount(),
    });
  }, [queryClient]);
  const handleNotification = useCallback(
    (frame: RealtimeNotificationFrame) => {
      mergeRealtimeNotificationIntoCache(userPublicId, frame);
    },
    [userPublicId]
  );
  const handleResourceEvent = useCallback(
    (frame: RealtimeResourceEventFrame) => {
      if (frame.eventType.startsWith("RootShelf")) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.rootShelf.all(),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.subShelf.all(),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.material.all(),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.blockPack.all(),
        });
      }
      if (frame.eventType.startsWith("BlockPack")) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.blockPack.all(),
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.block.all() });
      }
    },
    [queryClient]
  );

  return (
    <SharedAppRealtimeProvider
      userPublicId={userPublicId}
      onNotification={handleNotification}
      onResourceEvent={handleResourceEvent}
      onReconnect={refresh}
      onSyncError={message => toast.error(message)}
    >
      {children}
    </SharedAppRealtimeProvider>
  );
}
