import {
  RealtimePermission,
  RealtimePermissionSchema,
} from "@api/interfaces/enums";
import {
  RealtimeBinaryFrameType,
  type RealtimeBlockPackChannelStatus,
  type RealtimeConnectionState,
  type RealtimeErrorCode,
} from "@api/websocket";
import { useLocalPreferences } from "@hooks/useLocalPreferences";
import { useTranslation } from "@hooks/useTranslation";
import { BlockPackYjsCoordinator } from "@api/websocket";
import type { BlockPackDocumentStore } from "@lib/blockpack/interfaces/blockPackDocumentStore.interface";
import type { UUID } from "crypto";
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as Y from "yjs";
import type { z } from "zod";
import { useRealtimeConnection } from "@hooks/providers/RealtimeProviders/RealtimeConnectionProvider";

export const getBlockPackRoomName = (blockPackId: UUID | string) =>
  `block-pack:${blockPackId}`;

const RealtimeBlockPackChannelReleaseDelayMs =
  Number.parseInt(
    import.meta.env.VITE_REALTIME_BLOCK_PACK_CHANNEL_RELEASE_DELAY_MS ?? "250",
    10
  ) || 250;

export type RealtimeBlockPackChannel = {
  blockPackId: UUID;
  permission: z.infer<typeof RealtimePermissionSchema>;
  status: RealtimeBlockPackChannelStatus;
  connectorChannelId: number | null;
  doc: Y.Doc;
  provider: BlockPackYjsCoordinator;
  error: string | null;
  lifecycleErrorCode: RealtimeErrorCode | null;
  lastUpdateSequence: number | null;
  documentQuotaPolicyVersion: number | null;
  maximumBlockCount: number | null;
  hasSubscribed: boolean;
  hasRejectedDraft: boolean;
};

type RealtimeChannelStore = RealtimeBlockPackChannel & {
  retainCount: number;
  isDisposed: boolean;
};

export type RealtimeContextType = {
  rootState: RealtimeConnectionState;
  connectionId: string | null;
  version: number;
  getOrCreateBlockPackChannel: (
    blockPackId: UUID,
    permission: z.infer<typeof RealtimePermissionSchema>
  ) => RealtimeBlockPackChannel;
  retainBlockPackChannel: (
    blockPackId: UUID,
    permission: z.infer<typeof RealtimePermissionSchema>
  ) => RealtimeBlockPackChannel;
  releaseBlockPackChannel: (blockPackId: UUID) => void;
  getBlockPackChannel: (blockPackId: UUID) => RealtimeBlockPackChannel | null;
  resyncBlockPackChannel: (
    blockPackId: UUID,
    permission: z.infer<typeof RealtimePermissionSchema>
  ) => Promise<void>;
  activeBlockPackChannelCount: number;
};

export const RealtimeContext = createContext<RealtimeContextType | undefined>(
  undefined
);

export const BlockPackRealtimeProvider = ({
  children,
  userPublicId,
  store,
  isReadOnly,
  onSyncError,
}: {
  children: React.ReactNode;
  userPublicId: string | null;
  store?: BlockPackDocumentStore;
  isReadOnly: boolean;
  onSyncError?: (message: string) => void;
}) => {
  const { client, rootState, connectionId } = useRealtimeConnection();
  const { t } = useTranslation();
  const channelsRef = useRef<Map<UUID, RealtimeChannelStore>>(new Map());
  const releaseTimersRef = useRef<Map<UUID, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const rejectedDraftBlockPackIdsRef = useRef<Set<UUID>>(new Set());
  const { preferences } = useLocalPreferences();
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;
  const [version, setVersion] = useState(0);
  const activeBlockPackChannelCount = Array.from(
    channelsRef.current.values()
  ).filter(channel => channel.retainCount > 0 && !channel.isDisposed).length;

  const rerender = useCallback(() => setVersion(value => value + 1), []);

  const clearReleaseTimer = useCallback((blockPackId: UUID) => {
    const releaseTimer = releaseTimersRef.current.get(blockPackId);
    if (!releaseTimer) return;
    clearTimeout(releaseTimer);
    releaseTimersRef.current.delete(blockPackId);
  }, []);

  const disposeBlockPackChannel = useCallback(
    (channel: RealtimeChannelStore) => {
      if (channel.isDisposed) return;
      clearReleaseTimer(channel.blockPackId);
      channel.provider.setReadOnly(true);
      channel.provider.disconnect();
      void channel.provider.destroy();
      channel.doc.destroy();
      channel.connectorChannelId = null;
      channel.hasRejectedDraft = false;
      channel.isDisposed = true;
    },
    [clearReleaseTimer]
  );

  const setChannelStatus = useCallback(
    (blockPackId: string, status: RealtimeBlockPackChannelStatus) => {
      const channel = channelsRef.current.get(blockPackId as UUID);
      if (!channel) return;
      channel.status = status;
      if (status !== "error") channel.error = null;
      if (status === "idle" || status === "unsubscribed") {
        channel.connectorChannelId = null;
        channel.provider.disconnect();
      }
      rerender();
    },
    [rerender]
  );

  const flushAllBlockPackDocumentUpdates = useCallback(() => {
    for (const channel of channelsRef.current.values()) {
      channel.provider.flushPendingDocumentUpdatesNow();
    }
  }, []);

  const showSyncError = useCallback(
    (message: string) => {
      if (preferencesRef.current.syncNotifications) onSyncError?.(message);
    },
    [onSyncError]
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined")
      return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushAllBlockPackDocumentUpdates();
      }
    };

    window.addEventListener("pagehide", flushAllBlockPackDocumentUpdates);
    window.addEventListener("beforeunload", flushAllBlockPackDocumentUpdates);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("pagehide", flushAllBlockPackDocumentUpdates);
      window.removeEventListener(
        "beforeunload",
        flushAllBlockPackDocumentUpdates
      );
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [flushAllBlockPackDocumentUpdates]);

  const createBlockPackChannel = useCallback(
    (
      blockPackId: UUID,
      permission: z.infer<typeof RealtimePermissionSchema>,
      retainCount = 0
    ): RealtimeChannelStore => {
      if (!store)
        throw new Error(
          "BlockPack document storage must be provided by the application"
        );
      const doc = new Y.Doc();
      const provider = new BlockPackYjsCoordinator(
        doc,
        blockPackId,
        userPublicId,
        store
      );
      provider.setReadOnly(permission === RealtimePermission.Read);
      return {
        blockPackId,
        permission,
        status: "idle",
        connectorChannelId: null,
        doc,
        provider,
        error: null,
        lifecycleErrorCode: null,
        lastUpdateSequence: null,
        documentQuotaPolicyVersion: null,
        maximumBlockCount: null,
        hasSubscribed: false,
        hasRejectedDraft: rejectedDraftBlockPackIdsRef.current.has(blockPackId),
        retainCount,
        isDisposed: false,
      };
    },
    [userPublicId, store]
  );

  const getOrCreateBlockPackChannel = useCallback(
    (
      blockPackId: UUID,
      permission: z.infer<typeof RealtimePermissionSchema>
    ) => {
      let channel = channelsRef.current.get(blockPackId);
      if (!channel) {
        channel = createBlockPackChannel(blockPackId, permission);
        channelsRef.current.set(blockPackId, channel);
      }

      if (channel.lifecycleErrorCode !== null) return channel;

      channel.permission = permission;
      channel.provider.setReadOnly(permission === RealtimePermission.Read);
      return channel;
    },
    [createBlockPackChannel]
  );

  const retainBlockPackChannel = useCallback(
    (
      blockPackId: UUID,
      permission: z.infer<typeof RealtimePermissionSchema>
    ) => {
      const channel = getOrCreateBlockPackChannel(blockPackId, permission);
      clearReleaseTimer(blockPackId);
      channel.retainCount += 1;
      if (channel.lifecycleErrorCode === null) {
        client.registerBlockPackChannel(blockPackId, permission);
      }
      rerender();
      return channel;
    },
    [clearReleaseTimer, client, getOrCreateBlockPackChannel, rerender]
  );

  const releaseBlockPackChannel = useCallback(
    (blockPackId: UUID) => {
      const channel = channelsRef.current.get(blockPackId);
      if (!channel) return;
      channel.retainCount = Math.max(0, channel.retainCount - 1);
      if (channel.retainCount > 0) return;

      clearReleaseTimer(blockPackId);
      const releaseTimer = setTimeout(() => {
        releaseTimersRef.current.delete(blockPackId);
        const latestChannel = channelsRef.current.get(blockPackId);
        if (!latestChannel || latestChannel.retainCount > 0) return;

        if (!latestChannel.isDisposed) {
          void latestChannel.provider.destroy();
          latestChannel.doc.destroy();
        }
        client.unregisterBlockPackChannel(blockPackId);
        channelsRef.current.delete(blockPackId);
        rerender();
      }, RealtimeBlockPackChannelReleaseDelayMs);
      releaseTimersRef.current.set(blockPackId, releaseTimer);
      rerender();
    },
    [clearReleaseTimer, client, rerender]
  );

  const getBlockPackChannel = useCallback((blockPackId: UUID) => {
    return channelsRef.current.get(blockPackId) ?? null;
  }, []);

  const resyncBlockPackChannel = useCallback(
    async (
      blockPackId: UUID,
      permission: z.infer<typeof RealtimePermissionSchema>
    ) => {
      clearReleaseTimer(blockPackId);
      const previousChannel = channelsRef.current.get(blockPackId);

      if (previousChannel && !previousChannel.isDisposed) {
        if (previousChannel.provider.hasUnconfirmedLocalChanges()) {
          const rejectedUpdate =
            await previousChannel.provider.snapshotLocalDocument();
          if (!isReadOnly && store) {
            await store.saveRejectedDraft(
              userPublicId,
              blockPackId,
              rejectedUpdate
            );
          }
          rejectedDraftBlockPackIdsRef.current.add(blockPackId);
          previousChannel.hasRejectedDraft = true;
        }
        previousChannel.provider.setReadOnly(true);
        previousChannel.provider.disconnect();
        if (!isReadOnly && store) {
          await previousChannel.provider.clearLocalDocument();
        }
        await previousChannel.provider.destroy();
        previousChannel.doc.destroy();
        previousChannel.isDisposed = true;
      }

      client.resetBlockPackChannel(blockPackId);

      const nextChannel = createBlockPackChannel(
        blockPackId,
        permission,
        previousChannel?.retainCount ?? 0
      );
      channelsRef.current.set(blockPackId, nextChannel);
      client.registerBlockPackChannel(blockPackId, permission);
      rerender();
    },
    [clearReleaseTimer, client, createBlockPackChannel, rerender, userPublicId]
  );

  useEffect(() => {
    const unsubscribe = client.subscribe({
      onState: state => {
        if (state !== "closed") return;
        for (const channel of channelsRef.current.values()) {
          channel.connectorChannelId = null;
          channel.status = "idle";
          channel.provider.disconnect();
        }
        rerender();
      },
      onChannelStatus: setChannelStatus,
      onChannelTicket: (blockPackId, ticket) => {
        const channel = channelsRef.current.get(blockPackId as UUID);
        if (!channel) return;
        channel.documentQuotaPolicyVersion = ticket.documentQuotaPolicyVersion;
        channel.maximumBlockCount = ticket.maximumBlockCount;
        channel.lastUpdateSequence = ticket.lastUpdateSequence;
        rerender();
      },
      onChannelSubscribed: (blockPackId, frame, permission) => {
        const channel = channelsRef.current.get(blockPackId as UUID);
        if (!channel) return;
        channel.connectorChannelId = frame.connectorChannelId;
        channel.permission = permission;
        channel.documentQuotaPolicyVersion = frame.documentQuotaPolicyVersion;
        channel.maximumBlockCount = frame.maximumBlockCount;
        channel.hasSubscribed = true;
        channel.provider.setReadOnly(permission === RealtimePermission.Read);
        channel.provider.connect((type, payload) => {
          return client.sendBlockPackBinary(blockPackId, type, payload);
        }, channel.lastUpdateSequence ?? undefined);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("notegic:realtime-presence-snapshot", {
              detail: {
                blockPackId,
                participants: frame.participants,
              },
            })
          );
        }
        rerender();
      },
      onChannelBinary: (blockPackId, frame) => {
        const channel = channelsRef.current.get(blockPackId as UUID);
        if (!channel) return;
        try {
          if (frame.type === RealtimeBinaryFrameType.YjsDocument) {
            channel.provider.applyDocumentUpdate(frame.payload);
          } else if (frame.type === RealtimeBinaryFrameType.Awareness) {
            channel.provider.applyAwarenessUpdate(frame.payload);
          }
        } catch (error) {
          console.error(
            "[BlockPackRealtimeProvider] failed to apply realtime update",
            error
          );
          client.unregisterBlockPackChannel(blockPackId);
          channel.error = "Failed to apply realtime document update.";
          channel.connectorChannelId = null;
          channel.status = "error";
          channel.provider.setReadOnly(true);
          channel.provider.disconnect();
          showSyncError(t("workspace.notifications.realtimeResyncRequired"));
          rerender();
        }
      },
      onPresence: (blockPackId, frame) => {
        if (typeof window === "undefined") return;
        window.dispatchEvent(
          new CustomEvent("notegic:realtime-presence", {
            detail: { blockPackId, frame },
          })
        );
      },
      onChannelError: (blockPackId, frame) => {
        const channel = channelsRef.current.get(blockPackId as UUID);
        if (!channel) return;
        if (frame.code === "block_pack_quota_exceeded") {
          channel.error = frame.message;
          channel.connectorChannelId = null;
          channel.status = "error";
          channel.provider.setReadOnly(true);
          channel.provider.disconnect();
          showSyncError(t("workspace.notifications.realtimeError"));
          rerender();

          void (async () => {
            try {
              const rejectedUpdate =
                await channel.provider.snapshotLocalDocument();
              if (!isReadOnly && store) {
                await store.saveRejectedDraft(
                  userPublicId,
                  channel.blockPackId,
                  rejectedUpdate
                );
              }
              rejectedDraftBlockPackIdsRef.current.add(channel.blockPackId);
              if (channelsRef.current.get(channel.blockPackId) !== channel) {
                return;
              }
              await resyncBlockPackChannel(
                channel.blockPackId,
                channel.permission
              );
            } catch (error) {
              console.error(
                "[BlockPackRealtimeProvider] failed to preserve quota-rejected draft",
                error
              );
              channel.error = frame.message;
              channel.status = "error";
              rerender();
              showSyncError(t("workspace.notifications.realtimeError"));
            }
          })();
          return;
        }
        if (channel.lifecycleErrorCode !== null) return;

        if (frame.code === "channel_not_found") {
          channel.error = null;
          channel.connectorChannelId = null;
          channel.status = "idle";
          channel.provider.disconnect();
          rerender();
          return;
        }

        if (
          frame.code === "worker_unavailable" ||
          frame.code === "channel_backpressure" ||
          ((frame.code === "resubscribe_required" ||
            frame.code === "resync_required") &&
            frame.recoverable === true)
        ) {
          channel.error = null;
          channel.connectorChannelId = null;
          channel.status = "idle";
          channel.provider.disconnect();
          rerender();
          return;
        }

        channel.error = frame.message;
        channel.connectorChannelId = null;
        if (frame.code === "permission_revoked") {
          channel.lifecycleErrorCode = frame.code;
          channel.status = "error";
          void disposeBlockPackChannel(channel);
          showSyncError(t("workspace.notifications.blockPackRoomUnavailable"));
        } else if (frame.code === "resource_unavailable") {
          channel.lifecycleErrorCode = frame.code;
          channel.status = "error";
          void disposeBlockPackChannel(channel);
          showSyncError(t("workspace.notifications.blockPackUnavailable"));
        } else if (
          frame.code === "resync_required" ||
          frame.code === "resubscribe_required" ||
          frame.code === "channel_backpressure"
        ) {
          channel.lifecycleErrorCode = frame.code;
          channel.status = "error";
          channel.provider.setReadOnly(true);
          channel.provider.disconnect();
          showSyncError(t("workspace.notifications.realtimeResyncRequired"));
        } else {
          channel.provider.disconnect();
          showSyncError(t("workspace.notifications.realtimeError"));
        }
        rerender();
      },
    });
    return unsubscribe;
  }, [
    client,
    disposeBlockPackChannel,
    isReadOnly,
    rerender,
    resyncBlockPackChannel,
    setChannelStatus,
    showSyncError,
    store,
    t,
    userPublicId,
  ]);

  const value = useMemo<RealtimeContextType>(
    () => ({
      rootState,
      connectionId,
      version,
      activeBlockPackChannelCount,
      getOrCreateBlockPackChannel,
      retainBlockPackChannel,
      releaseBlockPackChannel,
      getBlockPackChannel,
      resyncBlockPackChannel,
    }),
    [
      connectionId,
      activeBlockPackChannelCount,
      getBlockPackChannel,
      getOrCreateBlockPackChannel,
      releaseBlockPackChannel,
      resyncBlockPackChannel,
      retainBlockPackChannel,
      rootState,
      version,
    ]
  );

  return (
    <RealtimeContext.Provider value={value}>
      {children}
    </RealtimeContext.Provider>
  );
};
