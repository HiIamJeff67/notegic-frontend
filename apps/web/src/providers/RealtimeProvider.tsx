import { useApolloClient } from "@apollo/client/react";
import {
  SearchItemsDocument,
  SearchRootShelvesDocument,
} from "@packages/api/graphql/generated/graphql";
import type { ListNotificationsResponse } from "@packages/api/interfaces/notification.interface";
import type { Notification as NotificationRecord } from "@packages/api/interfaces/types/notification.type";
import {
  mutationFnCreateMyBlockPackChannelTicket,
  mutationFnCreateMyRealtimeConnectionTicket,
} from "@packages/api/invokers/realtime.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import { queryKeys } from "@packages/api/queryKeys";
import type {
  RealtimeNotificationFrame,
  RealtimeResourceEventFrame,
} from "@packages/api/websocket";
import type { RealtimeClientOptions } from "@packages/api/websocket/client";
import { createBrowserRealtimeTransport } from "@packages/api/websocket/transport";
import {
  AppRealtimeProvider,
  BlockPackRealtimeProvider,
  RealtimeConnectionProvider,
} from "@packages/hooks/providers/RealtimeProviders";
import toast from "@packages/components/toast/toast";
import type { InfiniteData } from "@tanstack/react-query";
import { useCallback } from "react";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import { isVirtualMode } from "@/api/functions/helpers/availability";
import {
  CreateMyBlockPackChannelTicket,
  CreateMyRealtimeConnectionTicket,
} from "@/api/functions/realtime.serverFn";
import { localDB } from "@/api/local/db";
import { YjsDocumentStore } from "@/api/local/yjsDocumentStore";
import { useUser } from "@/hooks/useUser";

const connection: RealtimeClientOptions["getConnectionTicket"] = async () =>
  (
    await mutationFnCreateMyRealtimeConnectionTicket(
      { header: getClientRequestHeaders(), body: {} },
      CreateMyRealtimeConnectionTicket
    )
  ).data;

const channel: RealtimeClientOptions["getBlockPackChannelTicket"] = async (
  blockPackId,
  permission
) =>
  (
    await mutationFnCreateMyBlockPackChannelTicket(
      { header: getClientRequestHeaders(), body: { blockPackId, permission } },
      CreateMyBlockPackChannelTicket
    )
  ).data;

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

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { userData } = useUser();
  const apollo = useApolloClient();
  const queryClient = getQueryClient();
  const refetch = useCallback(() => {
    void queryClient.invalidateQueries({ refetchType: "active" });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.notification.list(),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.notification.unreadCount(),
    });
    void apollo.refetchQueries({ include: "active" });
  }, [apollo, queryClient]);
  const resource = useCallback(
    (frame: RealtimeResourceEventFrame) => {
      const root = frame.eventType.startsWith("RootShelf");
      const block = frame.eventType.startsWith("BlockPack");

      if (root) {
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
      if (block) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.blockPack.all(),
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.block.all() });
      }

      if (
        (root &&
          (frame.eventType === "RootShelfDeleted" ||
            frame.eventType === "RootShelfPermissionRevoked")) ||
        (block && frame.eventType === "BlockPackDeleted")
      ) {
        apollo.cache.evict({
          id: apollo.cache.identify({
            __typename: root ? "PrivateRootShelf" : "PrivateItem",
            id: frame.resourceId,
          }),
        });
        apollo.cache.gc();
      }
      if (root || block) {
        void apollo.refetchQueries({
          include: [root ? SearchRootShelvesDocument : SearchItemsDocument],
        });
      }
    },
    [apollo, queryClient]
  );

  const userPublicId = userData?.publicId ?? null;
  const notification = useCallback(
    (frame: RealtimeNotificationFrame) => {
      if (!userPublicId) return;
      mergeRealtimeNotificationIntoCache(userPublicId, frame);
    },
    [userPublicId]
  );
  return (
    <RealtimeConnectionProvider
      key={userPublicId ?? "signed-out"}
      userPublicId={userPublicId}
      disabled={isVirtualMode()}
      getConnectionTicket={connection}
      getBlockPackChannelTicket={channel}
      transport={createBrowserRealtimeTransport}
    >
      <AppRealtimeProvider
        userPublicId={userPublicId}
        onNotification={notification}
        onResourceEvent={resource}
        onReconnect={refetch}
        onSyncError={message => toast.error(message)}
      >
        <BlockPackRealtimeProvider
          userPublicId={userPublicId}
          store={YjsDocumentStore}
          isReadOnly={localDB.isReadOnly}
          onSyncError={message => toast.error(message)}
        >
          {children}
        </BlockPackRealtimeProvider>
      </AppRealtimeProvider>
    </RealtimeConnectionProvider>
  );
}
