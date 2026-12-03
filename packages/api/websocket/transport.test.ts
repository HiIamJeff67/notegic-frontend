import { createTauriRealtimeTransport } from "@api/websocket/transport";

const mockInvoke = jest.fn();

class TestChannel<T> {
  onmessage: (message: T) => void;

  constructor(onmessage: (message: T) => void) {
    this.onmessage = onmessage;
  }
}

const createTransport = (userAgent: string, origin: string) =>
  createTauriRealtimeTransport({
    userAgent,
    origin,
    Channel: TestChannel,
    invoke: (command, args) => mockInvoke(command, args),
  });

const connectCommand = "plugin:websocket|connect";
const sendCommand = "plugin:websocket|send";

describe("Tauri realtime transport", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
  });

  it("preserves frames delivered before connect resolves and sends handshake headers", async () => {
    mockInvoke.mockImplementation(
      async (command: string, args: Record<string, unknown>) => {
        if (command === connectCommand) {
          const onMessage = args.onMessage as {
            onmessage: (message: unknown) => void;
          };
          onMessage.onmessage({
            type: "Text",
            data: JSON.stringify({ type: "ready", connectionId: "connection" }),
          });
          return 7;
        }
      }
    );
    const socket = createTransport(
      "Notegic test agent",
      "https://www.notegic.com"
    )("wss://realtime.notegic.com/v1", "connection-ticket");
    const opened = jest.fn();
    const received = jest.fn();
    socket.onopen = opened;
    socket.onmessage = received;

    await new Promise(resolve => setTimeout(resolve, 0));

    expect(opened).toHaveBeenCalledTimes(1);
    expect(received).toHaveBeenCalledWith({
      data: JSON.stringify({ type: "ready", connectionId: "connection" }),
    });
    expect(mockInvoke).toHaveBeenCalledWith(
      connectCommand,
      expect.objectContaining({
        url: "wss://realtime.notegic.com/v1",
        config: {
          headers: [
            ["Sec-WebSocket-Protocol", "connection-ticket"],
            ["User-Agent", "Notegic test agent"],
            ["Origin", "https://www.notegic.com"],
          ],
        },
      })
    );
  });

  it("converts binary frames and keeps sends in order", async () => {
    mockInvoke.mockResolvedValue(9);
    const socket = createTransport("agent", "https://www.notegic.com")(
      "wss://realtime.notegic.com/v1",
      "ticket"
    );
    await new Promise(resolve => setTimeout(resolve, 0));

    socket.send("control");
    socket.send(new Uint8Array([1, 2, 3]));
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(
      mockInvoke.mock.calls.filter(([command]) => command === sendCommand)
    ).toEqual([
      [sendCommand, { id: 9, message: { type: "Text", data: "control" } }],
      [sendCommand, { id: 9, message: { type: "Binary", data: [1, 2, 3] } }],
    ]);
  });

  it("converts incoming binary frames and replies to server pings", async () => {
    let onMessage: { onmessage: (message: unknown) => void } | undefined;
    mockInvoke.mockImplementation(
      async (command: string, args: Record<string, unknown>) => {
        if (command === connectCommand) {
          onMessage = args.onMessage as typeof onMessage;
          return 11;
        }
      }
    );
    const socket = createTransport("agent", "https://www.notegic.com")(
      "wss://realtime.notegic.com/v1",
      "ticket"
    );
    const received = jest.fn();
    socket.onmessage = received;
    await new Promise(resolve => setTimeout(resolve, 0));

    onMessage?.onmessage({ type: "Binary", data: [1, 2, 3] });
    onMessage?.onmessage({ type: "Ping", data: [4, 5] });
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(received).toHaveBeenCalledWith({
      data: new Uint8Array([1, 2, 3]).buffer,
    });
    expect(mockInvoke).toHaveBeenCalledWith(sendCommand, {
      id: 11,
      message: { type: "Pong", data: [4, 5] },
    });
  });

  it("closes a connection that resolves after the caller has stopped it", async () => {
    let resolveConnection: (id: number) => void = () => {};
    mockInvoke.mockImplementation((command: string) =>
      command === connectCommand
        ? new Promise<number>(resolve => {
            resolveConnection = resolve;
          })
        : Promise.resolve()
    );
    const socket = createTransport("agent", "https://www.notegic.com")(
      "wss://realtime.notegic.com/v1",
      "ticket"
    );
    const opened = jest.fn();
    const closed = jest.fn();
    socket.onopen = opened;
    socket.onclose = closed;
    socket.close();
    resolveConnection(13);
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(opened).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledWith({
      code: 1000,
      reason: "Realtime connection stopped.",
    });
    expect(mockInvoke).toHaveBeenCalledWith(sendCommand, {
      id: 13,
      message: {
        type: "Close",
        data: { code: 1000, reason: "Realtime connection stopped." },
      },
    });
  });

  it("notifies the caller when the native connection fails", async () => {
    mockInvoke.mockRejectedValue("WebSocket protocol error: 403 Forbidden");
    const socket = createTransport("agent", "https://www.notegic.com")(
      "wss://realtime.notegic.com/v1",
      "ticket"
    );
    const errored = jest.fn();
    const closed = jest.fn();
    socket.onerror = errored;
    socket.onclose = closed;

    await new Promise(resolve => setTimeout(resolve, 0));

    expect(errored).toHaveBeenCalledWith({
      type: "error",
    });
    expect(closed).toHaveBeenCalledWith({
      code: 1006,
      reason: "Realtime connection failed.",
    });
  });
});
