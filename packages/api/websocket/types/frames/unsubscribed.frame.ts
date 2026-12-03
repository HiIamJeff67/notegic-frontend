import { NotegicAPIError } from "@api/exceptions";
import { RealtimeError } from "@api/exceptions/client/realtime.exception";
import { RealtimeProtocolVersion } from "@api/websocket/version";

export type RealtimeUnsubscribedFrame = {
  version: typeof RealtimeProtocolVersion;
  type: "unsubscribed";
  requestId?: string;
  channelType: "BlockPack";
  channelId: string;
  connectorChannelId: number;
};

export const parseRealtimeUnsubscribedFrame = (
  frame: Record<string, unknown>
): RealtimeUnsubscribedFrame => {
  if (
    frame.channelType !== "BlockPack" ||
    typeof frame.channelId !== "string" ||
    typeof frame.connectorChannelId !== "number" ||
    !Number.isInteger(frame.connectorChannelId) ||
    frame.connectorChannelId < 0
  ) {
    throw new NotegicAPIError(RealtimeError.InvalidFrameShape());
  }

  return {
    version: RealtimeProtocolVersion,
    type: "unsubscribed",
    requestId:
      typeof frame.requestId === "string" ? frame.requestId : undefined,
    channelType: "BlockPack",
    channelId: frame.channelId,
    connectorChannelId: frame.connectorChannelId,
  };
};
