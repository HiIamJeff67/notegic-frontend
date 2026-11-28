import { NotegicAPIError } from "@packages/api/exceptions";
import { RealtimeError } from "@packages/api/exceptions/client/realtime.exception";
import { RealtimeProtocolVersion } from "@packages/api/websocket/version";

export type RealtimeHeartbeatFrame = {
  version: typeof RealtimeProtocolVersion;
  type: "heartbeat";
  requestId?: string;
  unixMilliNow: number;
};

export const parseRealtimeHeartbeatFrame = (
  frame: Record<string, unknown>
): RealtimeHeartbeatFrame => {
  if (
    typeof frame.unixMilliNow !== "number" ||
    !Number.isSafeInteger(frame.unixMilliNow)
  ) {
    throw new NotegicAPIError(RealtimeError.InvalidFrameShape());
  }

  return {
    version: RealtimeProtocolVersion,
    type: "heartbeat",
    requestId:
      typeof frame.requestId === "string" ? frame.requestId : undefined,
    unixMilliNow: frame.unixMilliNow,
  };
};
