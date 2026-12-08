import { BlockPackYjsCoordinator } from "@api/websocket/blockPackYjsCoordinator";
import { RealtimeBinaryFrameType } from "@api/websocket/types";
import type { BlockPackDocumentStore } from "@lib/blockpack/interfaces/blockPackDocumentStore.interface";
import {
  Awareness,
  applyAwarenessUpdate,
  encodeAwarenessUpdate,
  removeAwarenessStates,
} from "y-protocols/awareness";
import * as Y from "yjs";

const documentStore = {
  load: jest.fn(),
  save: jest.fn(),
  remove: jest.fn(),
  saveRejectedDraft: jest.fn(),
} as jest.Mocked<BlockPackDocumentStore>;
const load = jest.mocked(documentStore.load);
const remove = jest.mocked(documentStore.remove);

describe("BlockPackYjsCoordinator", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    remove.mockResolvedValue();
    load.mockResolvedValue(null);
    jest.mocked(documentStore.save).mockResolvedValue();
    jest.mocked(documentStore.saveRejectedDraft).mockResolvedValue();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    { lastUpdateSequence: 0, readOnly: false, shouldRecover: true },
    { lastUpdateSequence: 1, readOnly: false, shouldRecover: false },
    { lastUpdateSequence: 0, readOnly: true, shouldRecover: false },
  ])("recovers clean cached content only when the remote document is empty and writable ($lastUpdateSequence, readOnly=$readOnly)", async ({
    lastUpdateSequence,
    readOnly,
    shouldRecover,
  }) => {
    const cachedDocument = new Y.Doc();
    const paragraph = new Y.XmlElement("paragraph");
    paragraph.insert(0, [new Y.XmlText("Web document")]);
    cachedDocument.getXmlFragment("document-store").insert(0, [paragraph]);
    const update = Y.encodeStateAsUpdate(cachedDocument);
    load.mockResolvedValue({
      update,
      stateVector: Y.encodeStateVector(cachedDocument),
      needsFlush: false,
    });

    const document = new Y.Doc();
    const serverDocument = new Y.Doc();
    const provider = new BlockPackYjsCoordinator(
      document,
      "block-pack-id" as never,
      "user-id",
      documentStore
    );
    provider.setReadOnly(readOnly);
    const send = jest.fn((type: number, payload: Uint8Array) => {
      if (type === RealtimeBinaryFrameType.YjsDocument)
        Y.applyUpdate(serverDocument, payload);
      return true;
    });

    provider.connect(send, lastUpdateSequence);
    await provider.whenReady();
    await provider.flushPendingDocumentUpdatesNow();

    expect(
      send.mock.calls.filter(
        ([type]) => type === RealtimeBinaryFrameType.YjsDocument
      )
    ).toHaveLength(shouldRecover ? 1 : 0);
    expect(serverDocument.getXmlFragment("document-store").length > 0).toBe(
      shouldRecover
    );

    await provider.destroy();
    document.destroy();
    serverDocument.destroy();
    cachedDocument.destroy();
  });

  it("does not publish a remote awareness timeout as a local removal", async () => {
    jest.useFakeTimers();
    const document = new Y.Doc();
    const remoteDocument = new Y.Doc();
    const remoteAwareness = new Awareness(remoteDocument);
    remoteAwareness.setLocalState({ user: "remote-fixture" });
    const provider = new BlockPackYjsCoordinator(
      document,
      "block-pack-id" as never,
      "user-id",
      documentStore
    );
    const observerDocument = new Y.Doc();
    const observer = new Awareness(observerDocument);
    observer.setLocalState(null);
    const sentClientIds: number[] = [];
    observer.on(
      "update",
      (changes: { added: number[]; updated: number[]; removed: number[] }) => {
        sentClientIds.push(
          ...changes.added,
          ...changes.updated,
          ...changes.removed
        );
      }
    );
    provider.connect((type, payload) => {
      if (type === RealtimeBinaryFrameType.Awareness) {
        applyAwarenessUpdate(observer, payload, "fixture");
      }
      return true;
    });
    provider.applyAwarenessUpdate(
      encodeAwarenessUpdate(remoteAwareness, [remoteAwareness.clientID])
    );
    expect(provider.awareness.getStates().has(remoteAwareness.clientID)).toBe(
      true
    );
    sentClientIds.length = 0;

    // lib0 captures Date.now at import time, before Jest installs its clock.
    provider.awareness.meta.get(remoteAwareness.clientID)!.lastUpdated -=
      31_000;
    provider.awareness.meta.get(provider.awareness.clientID)!.lastUpdated -=
      16_000;
    jest.advanceTimersByTime(3_000);

    expect(provider.awareness.getStates().has(remoteAwareness.clientID)).toBe(
      false
    );
    expect(sentClientIds.length).toBeGreaterThan(0);
    expect(new Set(sentClientIds)).toEqual(
      new Set([provider.awareness.clientID])
    );

    await provider.destroy();
    document.destroy();
    remoteAwareness.destroy();
    remoteDocument.destroy();
    observer.destroy();
    observerDocument.destroy();
  });

  it("advances its awareness clock on reattachment after a server removal", async () => {
    const document = new Y.Doc();
    const serverDocument = new Y.Doc();
    const server = new Awareness(serverDocument);
    server.setLocalState(null);
    const provider = new BlockPackYjsCoordinator(
      document,
      "block-pack-id" as never,
      "user-id",
      documentStore
    );
    const send = (type: RealtimeBinaryFrameType, payload: Uint8Array) => {
      if (type === RealtimeBinaryFrameType.Awareness)
        applyAwarenessUpdate(server, payload, "fixture");
      return true;
    };
    provider.awareness.setLocalState({ user: "local-fixture" });
    const clientId = provider.awareness.clientID;
    provider.connect(send);
    const originalClock = server.meta.get(clientId)!.clock;
    provider.disconnect();
    removeAwarenessStates(server, [clientId], "detached");
    document.getMap("draft").set("text", "offline edit");

    provider.connect(send);

    expect(server.meta.get(clientId)!.clock).toBeGreaterThan(originalClock);
    expect(server.getStates().get(clientId)).toEqual({ user: "local-fixture" });
    expect(provider.awareness.clientID).toBe(clientId);
    expect(document.getMap("draft").get("text")).toBe("offline edit");
    expect(remove).not.toHaveBeenCalled();
    await provider.destroy();
    document.destroy();
    server.destroy();
    serverDocument.destroy();
  });

  it("replays sent but unconfirmed changes after disconnect without rebuilding the document", async () => {
    const document = new Y.Doc();
    const provider = new BlockPackYjsCoordinator(
      document,
      "block-pack-id" as never,
      "user-id",
      documentStore
    );
    const originalSend = jest.fn((type: number) => type > 0);
    provider.connect(originalSend);
    document.getMap("draft").set("text", "retained");
    await provider.flushPendingDocumentUpdatesNow();
    expect(
      originalSend.mock.calls.filter(
        ([type]) => type === RealtimeBinaryFrameType.YjsDocument
      )
    ).toHaveLength(1);

    provider.disconnect();
    const restored = new Y.Doc();
    const restoredSend = jest.fn((type: number, payload: Uint8Array) => {
      if (type === RealtimeBinaryFrameType.YjsDocument)
        Y.applyUpdate(restored, payload);
      return true;
    });
    provider.connect(restoredSend);
    await provider.flushPendingDocumentUpdatesNow();
    expect(
      restoredSend.mock.calls.filter(
        ([type]) => type === RealtimeBinaryFrameType.YjsDocument
      )
    ).toHaveLength(1);
    expect(restored.getMap("draft").get("text")).toBe("retained");
    expect(document.getMap("draft").get("text")).toBe("retained");
    expect(remove).not.toHaveBeenCalled();
    await provider.destroy();
    document.destroy();
    restored.destroy();
  });

  it("does not replay document changes after permission becomes read-only", async () => {
    const document = new Y.Doc();
    const provider = new BlockPackYjsCoordinator(
      document,
      "block-pack-id" as never,
      "user-id",
      documentStore
    );
    provider.connect(() => true);
    document.getMap("draft").set("text", "retained");
    await provider.flushPendingDocumentUpdatesNow();
    provider.setReadOnly(true);
    provider.disconnect();
    const send = jest.fn((type: number) => type > 0);
    provider.connect(send);
    await provider.flushPendingDocumentUpdatesNow();
    expect(
      send.mock.calls.filter(
        ([type]) => type === RealtimeBinaryFrameType.YjsDocument
      )
    ).toHaveLength(0);
    await provider.destroy();
    document.destroy();
  });

  it("replays a sent deletion without a new clock and tolerates duplicate recovery", async () => {
    const document = new Y.Doc();
    const server = new Y.Doc();
    server.getMap("draft").set("text", "remove me");
    const provider = new BlockPackYjsCoordinator(
      document,
      "block-pack-id" as never,
      "user-id",
      documentStore
    );
    provider.applyDocumentUpdate(Y.encodeStateAsUpdate(server));
    provider.connect(() => true);
    document.getMap("draft").delete("text");
    await provider.flushPendingDocumentUpdatesNow();
    for (let attempt = 0; attempt < 2; attempt++) {
      provider.disconnect();
      provider.connect((type, payload) => {
        if (type === RealtimeBinaryFrameType.YjsDocument)
          Y.applyUpdate(server, payload);
        return true;
      });
      await provider.flushPendingDocumentUpdatesNow();
      expect(server.getMap("draft").size).toBe(0);
    }
    await provider.destroy();
    document.destroy();
    server.destroy();
  });

  it("waits for hydration before clearing a local document", async () => {
    let resolveLoad: (value: null) => void = () => undefined;
    load.mockReturnValue(
      new Promise(resolve => {
        resolveLoad = resolve;
      })
    );

    const provider = new BlockPackYjsCoordinator(
      new Y.Doc(),
      "block-pack-id" as never,
      "user-id",
      documentStore
    );
    const clearPromise = provider.clearLocalDocument();

    await Promise.resolve();
    expect(remove).not.toHaveBeenCalled();

    resolveLoad(null);
    await clearPromise;

    expect(remove).toHaveBeenCalledWith("user-id", "block-pack-id");
    await provider.destroy();
  });

  it("does not log document content when local persistence fails", async () => {
    const log = jest.spyOn(console, "error").mockImplementation();
    const document = new Y.Doc();
    const provider = new BlockPackYjsCoordinator(
      document,
      "block-pack-id" as never,
      "user-id",
      documentStore
    );

    try {
      await provider.whenReady();
      jest
        .mocked(documentStore.save)
        .mockRejectedValueOnce(new Error("private document content"));
      document.getText("content").insert(0, "private document content");
      await provider.snapshotLocalDocument();

      expect(log).toHaveBeenCalledWith(
        "[RealtimeYjs] failed to persist local document cache",
        "Error"
      );
      expect(JSON.stringify(log.mock.calls)).not.toContain(
        "private document content"
      );
    } finally {
      await provider.destroy();
      document.destroy();
      log.mockRestore();
    }
  });
});

it("persists the rolled-back document instead of restoring a rejected local edit", async () => {
  load.mockResolvedValue(null);
  const doc = new Y.Doc();
  const id = "12345678-1234-4234-8234-123456789abc" as never;
  const coordinator = new BlockPackYjsCoordinator(
    doc,
    id,
    "user-id",
    documentStore
  );
  await coordinator.whenReady();
  doc.getText("content").insert(0, "Rejected edit");
  coordinator.setReadOnly(true);
  doc.getText("content").delete(0, 13);
  coordinator.setReadOnly(false);
  coordinator.queueDocumentSnapshot();
  await coordinator.snapshotLocalDocument();
  const saved = jest.mocked(documentStore.save).mock.calls.at(-1)!;
  const restored = new Y.Doc();
  Y.applyUpdate(restored, saved[2]);
  expect(restored.getText("content").toString()).toBe("");
  expect(saved[4]).toBe(true);
  await coordinator.destroy();
  restored.destroy();
  doc.destroy();
});
