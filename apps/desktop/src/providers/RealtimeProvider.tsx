import type { ReactNode } from "react";
import { RealtimeProvider as Provider } from "@packages/components/providers/RealtimeProvider";
import type { BlockPackDocumentStore } from "@packages/lib/blockpack/blockPackYjsCoordinator";
import type { RealtimeClientOptions } from "@packages/api/websocket/client";
import {
  mutationFnCreateMyBlockPackChannelTicket,
  mutationFnCreateMyRealtimeConnectionTicket,
} from "@packages/api/invokers/realtime.invoker";
import { getQueryClient } from "@packages/api/queryClient";
import {
  CreateMyBlockPackChannelTicket,
  CreateMyRealtimeConnectionTicket,
} from "../api/functions/realtime.function";
const connection: RealtimeClientOptions["getConnectionTicket"] = async () =>
  (
    await mutationFnCreateMyRealtimeConnectionTicket(
      { body: {} },
      CreateMyRealtimeConnectionTicket
    )
  ).data;

const channel: RealtimeClientOptions["getBlockPackChannelTicket"] = async (
  blockPackId,
  permission
) =>
  (
    await mutationFnCreateMyBlockPackChannelTicket(
      { body: { blockPackId, permission } },
      CreateMyBlockPackChannelTicket
    )
  ).data;

const refetch = () => {
  void getQueryClient().invalidateQueries({ refetchType: "active" });
};

export function RealtimeProvider({
  children,
  userPublicId,
  store,
  isReadOnly = false,
}: {
  children: ReactNode;
  userPublicId: string;
  store?: BlockPackDocumentStore;
  isReadOnly?: boolean;
}) {
  return (
    <Provider
      userPublicId={userPublicId}
      store={store}
      isReadOnly={isReadOnly}
      disabled={false}
      getConnectionTicket={connection}
      getBlockPackChannelTicket={channel}
      refetchQueries={refetch}
      onResourceEvent={refetch}
    >
      {children}
    </Provider>
  );
}
