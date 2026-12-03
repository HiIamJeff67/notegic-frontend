import {
  mutationFnCreateMyBlockPackChannelTicket,
  mutationFnCreateMyRealtimeConnectionTicket,
} from "@packages/api/invokers/realtime.invoker";
import type { RealtimeClientOptions } from "@packages/api/websocket/client";
import { createTauriRealtimeTransport } from "@packages/api/websocket/transport";
import { RealtimeConnectionProvider as SharedRealtimeConnectionProvider } from "@packages/hooks/providers/RealtimeProviders/RealtimeConnectionProvider";
import { APIURLPathDictionary } from "@packages/lib/url/api";
import { WebURLPathDictionary } from "@packages/lib/url/web";
import { Channel, invoke } from "@tauri-apps/api/core";
import { type ReactNode, useMemo } from "react";
import {
  CreateMyBlockPackChannelTicket,
  CreateMyRealtimeConnectionTicket,
} from "@/api/functions/realtime.function";
import { readNetworkOnline } from "@/invocations/network.invocation";

const connection: RealtimeClientOptions["getConnectionTicket"] = async () =>
  (
    await mutationFnCreateMyRealtimeConnectionTicket(
      { header: { userAgent: navigator.userAgent }, body: {} },
      CreateMyRealtimeConnectionTicket
    )
  ).data;

const channel: RealtimeClientOptions["getBlockPackChannelTicket"] = async (
  blockPackId,
  permission
) =>
  (
    await mutationFnCreateMyBlockPackChannelTicket(
      {
        header: { userAgent: navigator.userAgent },
        body: { blockPackId, permission },
      },
      CreateMyBlockPackChannelTicket
    )
  ).data;

function getRealtimeOrigin() {
  try {
    const apiOrigin = new URL(APIURLPathDictionary.origin()).origin;
    const apiHost = new URL(apiOrigin).hostname;
    if (
      import.meta.env.DEV &&
      (apiHost === "localhost" || apiHost === "127.0.0.1")
    ) {
      return apiOrigin;
    }
  } catch {
    // Use the public web origin when a local API origin is not configured.
  }
  return WebURLPathDictionary.origin();
}

export function RealtimeConnectionProvider({
  children,
  userPublicId,
}: {
  children: ReactNode;
  userPublicId: string;
}) {
  const transport = useMemo(
    () =>
      createTauriRealtimeTransport({
        userAgent: navigator.userAgent,
        origin: getRealtimeOrigin(),
        Channel,
        invoke,
      }),
    []
  );

  return (
    <SharedRealtimeConnectionProvider
      userPublicId={userPublicId}
      online={readNetworkOnline}
      getConnectionTicket={connection}
      getBlockPackChannelTicket={channel}
      transport={transport}
    >
      {children}
    </SharedRealtimeConnectionProvider>
  );
}
