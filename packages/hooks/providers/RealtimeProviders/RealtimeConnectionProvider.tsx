import type { RealtimeConnectionState } from "@api/websocket";
import type { RealtimeClientOptions } from "@api/websocket/client";
import { RealtimeClient } from "@api/websocket/client";
import type { RealtimeTransport } from "@api/websocket/types/transport.type";
import { useNetwork } from "@hooks/useNetwork";
import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type RealtimeConnectionContextValue = {
  client: RealtimeClient;
  rootState: RealtimeConnectionState;
  connectionId: string | null;
};

export const RealtimeConnectionContext = createContext<
  RealtimeConnectionContextValue | undefined
>(undefined);

export function RealtimeConnectionProvider({
  children,
  userPublicId,
  online,
  disabled = false,
  getConnectionTicket,
  getBlockPackChannelTicket,
  transport,
}: {
  children: React.ReactNode;
  userPublicId: string | null;
  online?: () => Promise<boolean>;
  disabled?: boolean;
  getConnectionTicket: RealtimeClientOptions["getConnectionTicket"];
  getBlockPackChannelTicket: RealtimeClientOptions["getBlockPackChannelTicket"];
  transport: RealtimeTransport;
}) {
  const { isOnline } = useNetwork(online);
  const [rootState, setRootState] = useState<RealtimeConnectionState>("idle");
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const client = useMemo(
    () =>
      new RealtimeClient({
        getConnectionTicket,
        getBlockPackChannelTicket,
        transport,
        onState: setRootState,
        onReady: setConnectionId,
      }),
    [getBlockPackChannelTicket, getConnectionTicket, transport]
  );

  useEffect(() => {
    if (!userPublicId || !isOnline || disabled) {
      client.stop();
      setRootState("idle");
      setConnectionId(null);
      return;
    }

    client.start();
    return () => client.stop();
  }, [client, disabled, isOnline, userPublicId]);

  const value = useMemo(
    () => ({ client, rootState, connectionId }),
    [client, connectionId, rootState]
  );

  return (
    <RealtimeConnectionContext.Provider value={value}>
      {children}
    </RealtimeConnectionContext.Provider>
  );
}

export function useRealtimeConnection() {
  const context = useContext(RealtimeConnectionContext);
  if (!context) {
    throw new Error(
      "useRealtimeConnection must be used within RealtimeConnectionProvider"
    );
  }
  return context;
}
