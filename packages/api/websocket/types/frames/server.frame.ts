import { NotegicAPIError } from "@api/exceptions";
import { RealtimeError } from "@api/exceptions/client/realtime.exception";
import { RealtimeProtocolVersion } from "@api/websocket/version";
import {
  parseRealtimeAckFrame,
  type RealtimeAckFrame,
} from "@api/websocket/types/frames/ack.frame";
import {
  parseRealtimeErrorFrame,
  type RealtimeErrorFrame,
} from "@api/websocket/types/frames/error.frame";
import {
  parseRealtimeHeartbeatFrame,
  type RealtimeHeartbeatFrame,
} from "@api/websocket/types/frames/heartbeat.frame";
import {
  parseRealtimeNotificationFrame,
  type RealtimeNotificationFrame,
} from "@api/websocket/types/frames/notification.frame";
import {
  parseRealtimePongFrame,
  type RealtimePongFrame,
} from "@api/websocket/types/frames/pong.frame";
import {
  parseRealtimePresenceFrame,
  type RealtimePresenceFrame,
} from "@api/websocket/types/frames/presence.frame";
import {
  parseRealtimeReadyFrame,
  type RealtimeReadyFrame,
} from "@api/websocket/types/frames/ready.frame";
import {
  parseRealtimeResourceEventFrame,
  type RealtimeResourceEventFrame,
} from "@api/websocket/types/frames/resourceEvent.frame";
import {
  parseRealtimeRoutineTaskLifecycleFrame,
  type RealtimeRoutineTaskLifecycleFrame,
} from "@api/websocket/types/frames/routineTaskLifecycle.frame";
import {
  parseRealtimeSubscribedFrame,
  type RealtimeSubscribedFrame,
} from "@api/websocket/types/frames/subscribed.frame";
import {
  parseRealtimeUnsubscribedFrame,
  type RealtimeUnsubscribedFrame,
} from "@api/websocket/types/frames/unsubscribed.frame";

export type RealtimeServerFrame =
  | RealtimeReadyFrame
  | RealtimePongFrame
  | RealtimeErrorFrame
  | RealtimeSubscribedFrame
  | RealtimeUnsubscribedFrame
  | RealtimeHeartbeatFrame
  | RealtimeAckFrame
  | RealtimePresenceFrame
  | RealtimeResourceEventFrame
  | RealtimeNotificationFrame
  | RealtimeRoutineTaskLifecycleFrame;

export const parseRealtimeServerFrame = (data: string): RealtimeServerFrame => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    throw new NotegicAPIError(RealtimeError.InvalidJsonFrame());
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new NotegicAPIError(RealtimeError.InvalidFrameShape());
  }
  const frame = parsed as Record<string, unknown>;

  if (frame.version !== RealtimeProtocolVersion) {
    throw new NotegicAPIError(RealtimeError.UnsupportedProtocolVersion());
  }
  if (typeof frame.type !== "string") {
    throw new NotegicAPIError(RealtimeError.MissingFrameType());
  }

  switch (frame.type) {
    case "ready":
      return parseRealtimeReadyFrame(frame);
    case "resource-event":
      return parseRealtimeResourceEventFrame(frame);
    case "notification":
      return parseRealtimeNotificationFrame(frame);
    case "routine-task-lifecycle":
      return parseRealtimeRoutineTaskLifecycleFrame(frame);
    case "presence-joined":
    case "presence-left":
    case "presence-updated":
      return parseRealtimePresenceFrame(frame);
    case "pong":
      return parseRealtimePongFrame(frame);
    case "error":
      return parseRealtimeErrorFrame(frame);
    case "subscribed":
      return parseRealtimeSubscribedFrame(frame);
    case "unsubscribed":
      return parseRealtimeUnsubscribedFrame(frame);
    case "heartbeat":
      return parseRealtimeHeartbeatFrame(frame);
    case "ack":
    case "acknowledged":
      return parseRealtimeAckFrame(frame);
    default:
      throw new NotegicAPIError(RealtimeError.UnsupportedFrameType(frame.type));
  }
};
