import type { RealtimeSocket } from "@api/websocket/socket";

export type RealtimeTransport = (
  url: string,
  connectionTicket: string
) => RealtimeSocket;
