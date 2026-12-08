import { NotegicAPIError, NotegicException } from "@api/exceptions";
import { RealtimePermission } from "@api/interfaces/enums";
import { RealtimeClient } from "@api/websocket/client";
import type { RealtimeSocket } from "@api/websocket/socket";
import { RealtimeSocketState } from "@api/websocket/types/socketState.type";
import { RealtimeProtocolVersion } from "@api/websocket/version";

jest.mock("@lib/url/api", () => ({
  APIURLPathDictionary: {
    realtime: { webSocket: (endpoint: string) => endpoint },
  },
}));

class TestRealtimeSocket implements RealtimeSocket {
  readyState: number = RealtimeSocketState.Connecting;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;

  send() {}

  close(code = 1000, reason = "") {
    this.readyState = RealtimeSocketState.Closed;
    this.onclose?.({ code, reason } as CloseEvent);
  }

  open() {
    this.readyState = RealtimeSocketState.Open;
    this.onopen?.(new Event("open"));
  }

  receive(data: string) {
    this.onmessage?.({ data } as MessageEvent);
  }
}

describe("RealtimeClient authentication failures", () => {
  it("stops reconnecting when the connection ticket request is rejected", async () => {
    const authenticationFailure = jest.fn();
    const socket = new TestRealtimeSocket();
    const client = new RealtimeClient({
      getConnectionTicket: jest.fn().mockRejectedValue(
        new NotegicAPIError(
          new NotegicException({
            reason: "Unauthorized",
            domain: "Auth",
            operation: "Create",
            message: "Session expired",
            retryable: true,
          })
        )
      ),
      getBlockPackChannelTicket: jest.fn(),
      transport: jest.fn(() => socket),
      onAuthFailure: authenticationFailure,
    });

    client.start();
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(authenticationFailure).toHaveBeenCalledTimes(1);
    expect(socket.readyState).toBe(RealtimeSocketState.Connecting);
    client.stop();
  });

  it("stops reconnecting when a channel ticket request is rejected", async () => {
    const authenticationFailure = jest.fn();
    const socket = new TestRealtimeSocket();
    const client = new RealtimeClient({
      getConnectionTicket: jest.fn().mockResolvedValue({
        realtimeEndpoint: "wss://realtime.notegic.com/v1",
        realtimeProtocolVersion: RealtimeProtocolVersion,
        connectionTicket: "connection-ticket",
        expiresAt: new Date(Date.now() + 60_000),
      }),
      getBlockPackChannelTicket: jest.fn().mockRejectedValue(
        new NotegicAPIError(
          new NotegicException({
            reason: "InvalidSession",
            domain: "Auth",
            operation: "Create",
            message: "Session expired",
            retryable: true,
          })
        )
      ),
      transport: jest.fn(() => socket),
      onAuthFailure: authenticationFailure,
    });
    client.registerBlockPackChannel("block-pack-id", RealtimePermission.Write);

    client.start();
    await new Promise(resolve => setTimeout(resolve, 0));
    socket.open();
    socket.receive(
      JSON.stringify({
        version: RealtimeProtocolVersion,
        type: "ready",
        connectionId: "connection-id",
        resubscribeRequired: false,
      })
    );
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(authenticationFailure).toHaveBeenCalledTimes(1);
    expect(socket.readyState).toBe(RealtimeSocketState.Closed);
    client.stop();
  });
});
