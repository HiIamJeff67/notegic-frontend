import { useApolloClient } from "@apollo/client/react";
import { useCallback } from "react";
import { RealtimeProvider as Provider } from "@packages/components/providers/RealtimeProvider";
import { LocalYjsDocumentStore } from "@packages/lib/blockpack/localYjsDocumentStore";
import {
  mutationFnCreateMyRealtimeConnectionTicket,
  mutationFnCreateMyBlockPackChannelTicket,
} from "@packages/api/invokers/realtime.invoker";
import {
  SearchItemsDocument,
  SearchRootShelvesDocument,
} from "@packages/api/graphql/generated/graphql";
import type { RealtimeResourceEventFrame } from "@packages/api/websocket";
import type { RealtimeClientOptions } from "@packages/api/websocket/client";
import { useUser } from "@/hooks/useUser";
import { localDB } from "@/api/local/db";
import { isVirtualMode } from "@/api/functions/helpers/availability";
import { getClientRequestHeaders } from "@/api/functions/headers/clientHeaders";
import {
  CreateMyRealtimeConnectionTicket,
  CreateMyBlockPackChannelTicket,
} from "@/api/functions/realtime.serverFn";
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
export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const { userData } = useUser();
  const apollo = useApolloClient();
  const refetch = useCallback(() => {
    void apollo.refetchQueries({ include: "active" });
  }, [apollo]);
  const resource = useCallback(
    (frame: RealtimeResourceEventFrame) => {
      const root = frame.eventType.startsWith("RootShelf");
      const block = frame.eventType.startsWith("BlockPack");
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
      if (root || block)
        void apollo.refetchQueries({
          include: [root ? SearchRootShelvesDocument : SearchItemsDocument],
        });
    },
    [apollo]
  );
  return (
    <Provider
      userPublicId={userData?.publicId ?? null}
      store={LocalYjsDocumentStore}
      isReadOnly={localDB.isReadOnly}
      disabled={isVirtualMode()}
      getConnectionTicket={connection}
      getBlockPackChannelTicket={channel}
      refetchQueries={refetch}
      onResourceEvent={resource}
    >
      {children}
    </Provider>
  );
}
