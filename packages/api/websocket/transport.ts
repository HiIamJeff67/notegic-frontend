import type { RealtimeSocket } from "@api/websocket/socket";
import { RealtimeSocketState } from "@api/websocket/types/socketState.type";
import type { RealtimeTransport } from "@api/websocket/types/transport.type";

export const createBrowserRealtimeTransport: RealtimeTransport = (
  url,
  connectionTicket
) => new WebSocket(url, connectionTicket);

type TauriMessage =
  | { type: "Text"; data: string }
  | { type: "Binary"; data: number[] }
  | { type: "Ping" | "Pong"; data: number[] }
  | { type: "Close"; data: { code: number; reason: string } | null };

type TauriChannel = {
  onmessage: (message: TauriMessage) => void;
};

type TauriChannelConstructor = new (
  onmessage: (message: TauriMessage) => void
) => TauriChannel;

type TauriInvoke = (
  command: string,
  args: Record<string, unknown>
) => Promise<unknown>;

export const createTauriRealtimeTransport =
  ({
    userAgent,
    origin,
    Channel,
    invoke,
  }: {
    userAgent: string;
    origin: string;
    Channel: TauriChannelConstructor;
    invoke: TauriInvoke;
  }): RealtimeTransport =>
  (url, connectionTicket) =>
    new TauriRealtimeSocket(
      url,
      connectionTicket,
      userAgent,
      origin,
      Channel,
      invoke
    );

class TauriRealtimeSocket implements RealtimeSocket {
  readyState: number = RealtimeSocketState.Connecting;
  onopen: RealtimeSocket["onopen"] = null;
  onmessage: RealtimeSocket["onmessage"] = null;
  onerror: RealtimeSocket["onerror"] = null;
  onclose: RealtimeSocket["onclose"] = null;

  private connectionId: number | null = null;
  private closeRequested = false;
  private didClose = false;
  private readonly pendingMessages: TauriMessage[] = [];
  private sendQueue = Promise.resolve();
  private readonly channel: TauriChannel;

  constructor(
    private readonly url: string,
    private readonly connectionTicket: string,
    private readonly userAgent: string,
    private readonly origin: string,
    Channel: TauriChannelConstructor,
    private readonly invoke: TauriInvoke
  ) {
    this.channel = new Channel(message => this.receive(message));
    void this.connect();
  }

  send(data: string | ArrayBuffer | ArrayBufferView) {
    if (this.readyState !== RealtimeSocketState.Open)
      throw new Error("Realtime socket is not open.");

    const message: TauriMessage =
      typeof data === "string"
        ? { type: "Text", data }
        : {
            type: "Binary",
            data: Array.from(
              data instanceof ArrayBuffer
                ? new Uint8Array(data)
                : new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
            ),
          };
    this.sendQueue = this.sendQueue
      .then(() => this.sendMessage(message))
      .catch(() => this.fail());
  }

  close(code = 1000, reason = "Realtime connection closed.") {
    if (this.readyState >= RealtimeSocketState.Closing) return;
    this.closeRequested = true;
    this.readyState = RealtimeSocketState.Closing;
    if (this.connectionId === null) return;
    this.sendQueue = this.sendQueue
      .then(() => this.sendMessage({ type: "Close", data: { code, reason } }))
      .catch(() => {})
      .then(() => this.finishClose(code, reason));
  }

  private async connect() {
    try {
      this.connectionId = (await this.invoke("plugin:websocket|connect", {
        url: this.url,
        onMessage: this.channel,
        config: {
          headers: [
            ["Sec-WebSocket-Protocol", this.connectionTicket],
            ["User-Agent", this.userAgent],
            ["Origin", this.origin],
          ],
        },
      })) as number;
      if (this.closeRequested) {
        await this.sendMessage({
          type: "Close",
          data: { code: 1000, reason: "Realtime connection stopped." },
        }).catch(() => {});
        this.finishClose(1000, "Realtime connection stopped.");
        return;
      }

      this.readyState = RealtimeSocketState.Open;
      this.onopen?.({ type: "open" } as Event);
      for (const message of this.pendingMessages.splice(0)) {
        this.dispatch(message);
      }
    } catch {
      this.fail();
    }
  }

  private receive(message: TauriMessage | string) {
    if (typeof message === "string") {
      this.fail();
      return;
    }
    if (this.readyState !== RealtimeSocketState.Open) {
      this.pendingMessages.push(message);
      return;
    }
    this.dispatch(message);
  }

  private dispatch(message: TauriMessage) {
    if (message.type === "Text") {
      this.onmessage?.({ data: message.data } as MessageEvent);
    } else if (message.type === "Binary") {
      const data = Uint8Array.from(message.data).buffer;
      this.onmessage?.({ data } as MessageEvent);
    } else if (message.type === "Ping") {
      this.sendQueue = this.sendQueue
        .then(() => this.sendMessage({ type: "Pong", data: message.data }))
        .catch(() => this.fail());
    } else if (message.type === "Close") {
      this.finishClose(message.data?.code ?? 1000, message.data?.reason ?? "");
    }
  }

  private async sendMessage(message: TauriMessage) {
    if (this.connectionId === null)
      throw new Error("Realtime socket is closed.");
    await this.invoke("plugin:websocket|send", {
      id: this.connectionId,
      message,
    });
  }

  private fail() {
    if (this.didClose) return;
    this.onerror?.({ type: "error" } as Event);
    this.finishClose(1006, "Realtime connection failed.");
  }

  private finishClose(code: number, reason: string) {
    if (this.didClose) return;
    this.didClose = true;
    this.readyState = RealtimeSocketState.Closed;
    this.onclose?.({ code, reason } as CloseEvent);
  }
}
