import { NotegicAPIError } from "@api/exceptions";
import { RealtimeError } from "@api/exceptions/client/realtime.exception";
import { RealtimeProtocolVersion } from "@api/websocket/version";

export type RealtimeReadyFrame = {
  version: typeof RealtimeProtocolVersion;
  type: "ready";
  connectionId: string;
  resubscribeRequired: boolean;
};

export const parseRealtimeReadyFrame = (
  frame: Record<string, unknown>
): RealtimeReadyFrame => {
  if (typeof frame.connectionId !== "string") {
    throw new NotegicAPIError(RealtimeError.MissingReadyConnectionId());
  }
  if (typeof frame.resubscribeRequired !== "boolean") {
    throw new NotegicAPIError(RealtimeError.InvalidFrameShape());
  }

  return {
    version: RealtimeProtocolVersion,
    type: "ready",
    connectionId: frame.connectionId,
    resubscribeRequired: frame.resubscribeRequired,
  };
};
