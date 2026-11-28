import { NotegicAPIError } from "@packages/api/exceptions";
import { RealtimeError } from "@packages/api/exceptions/client/realtime.exception";
import { RealtimeProtocolVersion } from "@packages/api/websocket/version";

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
