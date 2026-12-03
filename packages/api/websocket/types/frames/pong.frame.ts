import { NotegicAPIError } from "@api/exceptions";
import { RealtimeError } from "@api/exceptions/client/realtime.exception";
import { RealtimeProtocolVersion } from "@api/websocket/version";

export type RealtimePongFrame = {
  version: typeof RealtimeProtocolVersion;
  type: "pong";
  requestId: string;
};

export const parseRealtimePongFrame = (
  frame: Record<string, unknown>
): RealtimePongFrame => {
  if (typeof frame.requestId !== "string") {
    throw new NotegicAPIError(RealtimeError.MissingPongRequestId());
  }

  return {
    version: RealtimeProtocolVersion,
    type: "pong",
    requestId: frame.requestId,
  };
};
