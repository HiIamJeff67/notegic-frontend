import {
  mutationFnCreateMyBlockPackChannelTicket,
  mutationFnCreateMyRealtimeConnectionTicket,
} from "@packages/api/invokers/realtime.invoker";
import { createBrowserRealtimeTransport } from "@packages/api/websocket/transport";
import type { RealtimeClientOptions } from "@packages/api/websocket/client";
import {
  AppRealtimeProvider,
  BlockPackRealtimeProvider,
  RealtimeConnectionProvider,
} from "@packages/hooks/providers/RealtimeProviders";
import type { BlockPackDocumentStore } from "@packages/lib/blockpack/interfaces/blockPackDocumentStore.interface";
import type {
  BlockPackYjsDocumentCacheContent,
  BlockPackYjsRejectedDraft,
} from "@packages/lib/blockpack/types/blockPackYjsCache.type";
import { IndexedDB, IndexedDBKey } from "@packages/lib/storage/indexedDB";
import type { ReactNode } from "react";
import {
  CreateMyBlockPackChannelTicket,
  CreateMyRealtimeConnectionTicket,
} from "@/api/functions/realtime.function";

const connection: RealtimeClientOptions["getConnectionTicket"] = async () =>
  (
    await mutationFnCreateMyRealtimeConnectionTicket(
      { header: { userAgent: navigator.userAgent }, body: {} },
      CreateMyRealtimeConnectionTicket
    )
  ).data;

const channel: RealtimeClientOptions["getBlockPackChannelTicket"] = async (
  blockPackId,
  permission
) =>
  (
    await mutationFnCreateMyBlockPackChannelTicket(
      {
        header: { userAgent: navigator.userAgent },
        body: { blockPackId, permission },
      },
      CreateMyBlockPackChannelTicket
    )
  ).data;

export const WebPeerYjsDocumentStore: BlockPackDocumentStore = {
  async load(owner, id) {
    if (!owner) return null;
    const cache = await IndexedDB.getItemByKey(
      IndexedDBKey.blockPackYjsDocuments,
      owner
    );
    const document = cache?.contents.find(item => item.blockPackId === id);
    return document
      ? {
          update: document.update,
          stateVector: document.stateVector,
          needsFlush: document.needsFlush,
        }
      : null;
  },
  async save(owner, id, update, stateVector, needsFlush) {
    if (!owner) return;
    const document: BlockPackYjsDocumentCacheContent = {
      blockPackId: id,
      update,
      stateVector,
      byteSize: update.byteLength + stateVector.byteLength,
      needsFlush,
      updatedAt: new Date(),
    };
    const saved = await IndexedDB.updateItem(
      IndexedDBKey.blockPackYjsDocuments,
      cache => {
        const contents = [
          ...(cache?.contents ?? []).filter(item => item.blockPackId !== id),
          document,
        ];
        return {
          header: {
            totalSize: contents.reduce((size, item) => size + item.byteSize, 0),
          },
          contents,
        };
      },
      owner
    );
    if (!saved) throw new Error("Failed to save the Web peer document.");
  },
  async remove(owner, id) {
    if (!owner) return;
    const saved = await IndexedDB.updateItem(
      IndexedDBKey.blockPackYjsDocuments,
      cache => {
        const contents = (cache?.contents ?? []).filter(
          item => item.blockPackId !== id
        );
        return {
          header: {
            totalSize: contents.reduce((size, item) => size + item.byteSize, 0),
          },
          contents,
        };
      },
      owner
    );
    if (!saved) throw new Error("Failed to remove the Web peer document.");
  },
  async saveRejectedDraft(owner, id, update) {
    if (!owner) return;
    const draft: BlockPackYjsRejectedDraft = {
      blockPackId: id,
      update,
      byteSize: update.byteLength,
      createdAt: new Date(),
    };
    const saved = await IndexedDB.updateItem(
      IndexedDBKey.blockPackYjsRejectedDrafts,
      cache => {
        const contents = [
          ...(cache?.contents ?? []).filter(item => item.blockPackId !== id),
          draft,
        ];
        return {
          header: {
            totalSize: contents.reduce((size, item) => size + item.byteSize, 0),
          },
          contents,
        };
      },
      owner
    );
    if (!saved) throw new Error("Failed to save the Web peer draft.");
  },
};

export function RealtimeTestConnectionProvider({
  children,
  userPublicId,
}: {
  children: ReactNode;
  userPublicId: string;
}) {
  return (
    <RealtimeConnectionProvider
      userPublicId={userPublicId}
      online={async () => true}
      getConnectionTicket={connection}
      getBlockPackChannelTicket={channel}
      transport={createBrowserRealtimeTransport}
    >
      <AppRealtimeProvider userPublicId={userPublicId}>
        {children}
      </AppRealtimeProvider>
    </RealtimeConnectionProvider>
  );
}

export function RealtimeTestProviders({
  children,
  userPublicId,
  store,
}: {
  children: ReactNode;
  userPublicId: string;
  store: BlockPackDocumentStore;
}) {
  return (
    <RealtimeTestConnectionProvider userPublicId={userPublicId}>
      <BlockPackRealtimeProvider
        userPublicId={userPublicId}
        store={store}
        isReadOnly={false}
      >
        {children}
      </BlockPackRealtimeProvider>
    </RealtimeTestConnectionProvider>
  );
}
