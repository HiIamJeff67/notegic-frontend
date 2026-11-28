import { RealtimePermissionSchema } from "@packages/api/interfaces/enums";
import { RealtimeProtocolVersion } from "@packages/api/websocket/version";
import type { z } from "zod";

export type RealtimeConnectionTicket = {
  realtimeEndpoint: string;
  realtimeProtocolVersion: typeof RealtimeProtocolVersion;
  connectionTicket: string;
  expiresAt: Date;
};

export type RealtimeBlockPackChannelTicket = {
  channelType: "BlockPack";
  channelId: string;
  roomName: string;
  fragmentName: string;
  schemaId: "notegic.blocknote";
  schemaVersion: 1;
  realtimeProtocolVersion: typeof RealtimeProtocolVersion;
  permission: z.infer<typeof RealtimePermissionSchema>;
  channelTicket: string;
  expiresAt: Date;
  documentQuotaPolicyVersion: number;
  maximumBlockCount: number;
  lastUpdateSequence: number;
  compactedUntilSequence: number;
};
