jest.mock("@packages/lib/storage/indexedDB", () => ({
  ...jest.requireActual("@packages/lib/storage/indexedDB"),
  IndexedDB: {
    getItemByKey: jest.fn(),
    updateItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

import { IndexedDB, IndexedDBKey } from "@packages/lib/storage/indexedDB";
import { YjsDocumentStore } from "@/api/local/yjsDocumentStore";

const getItemByKey = jest.mocked(IndexedDB.getItemByKey);
const updateItem = jest.mocked(IndexedDB.updateItem);
const removeItem = jest.mocked(IndexedDB.removeItem);

describe("YjsDocumentStore", () => {
  const caches = new Map<string, unknown>();

  beforeEach(() => {
    caches.clear();
    getItemByKey.mockImplementation(async (key, userPublicId) => {
      return (
        (caches.get(`${userPublicId ?? "global"}:${key}`) as never) ?? null
      );
    });
    updateItem.mockImplementation(async (key, updater, userPublicId) => {
      const cacheKey = `${userPublicId ?? "global"}:${key}`;
      caches.set(cacheKey, updater(caches.get(cacheKey) as never));
      return true;
    });
    removeItem.mockResolvedValue(true);
  });

  it("atomically keeps documents isolated by user while updating one cache", async () => {
    await Promise.all([
      YjsDocumentStore.save(
        "user-a",
        "document-a" as never,
        new Uint8Array([1]),
        new Uint8Array([2]),
        false
      ),
      YjsDocumentStore.save(
        "user-a",
        "document-b" as never,
        new Uint8Array([3, 4]),
        new Uint8Array([5]),
        true
      ),
      YjsDocumentStore.save(
        "user-b",
        "document-a" as never,
        new Uint8Array([6]),
        new Uint8Array([7]),
        false
      ),
    ]);

    await expect(
      YjsDocumentStore.load("user-a", "document-a" as never)
    ).resolves.toEqual(
      expect.objectContaining({
        blockPackId: "document-a",
        stateVector: new Uint8Array([2]),
      })
    );
    await expect(YjsDocumentStore.estimate("user-a")).resolves.toEqual({
      totalSize: 5,
      count: 2,
    });
    await expect(YjsDocumentStore.estimate("user-b")).resolves.toEqual({
      totalSize: 2,
      count: 1,
    });
    expect(updateItem).toHaveBeenCalledWith(
      IndexedDBKey.blockPackYjsDocuments,
      expect.any(Function),
      "user-a"
    );
  });

  it("retains unsent documents during cleanup and removes old snapshots", async () => {
    await YjsDocumentStore.save(
      "user-a",
      "pending" as never,
      new Uint8Array([1]),
      new Uint8Array([1]),
      true
    );
    await YjsDocumentStore.save(
      "user-a",
      "old" as never,
      new Uint8Array([2]),
      new Uint8Array([2]),
      false
    );
    const cache = caches.get(
      `${"user-a"}:${IndexedDBKey.blockPackYjsDocuments}`
    ) as { contents: Array<{ blockPackId: string; updatedAt: Date }> };
    cache.contents[1].updatedAt = new Date("2026-01-01T00:00:00.000Z");

    await YjsDocumentStore.cleanup(
      "user-a",
      new Date("2026-08-01T00:00:00.000Z")
    );

    await expect(YjsDocumentStore.estimate("user-a")).resolves.toEqual({
      totalSize: 2,
      count: 1,
    });
    await expect(
      YjsDocumentStore.load("user-a", "pending" as never)
    ).resolves.toEqual(expect.objectContaining({ needsFlush: true }));
    await expect(
      YjsDocumentStore.load("user-a", "old" as never)
    ).resolves.toBeNull();
  });

  it("surfaces IndexedDB write failures", async () => {
    updateItem.mockResolvedValue(false);

    await expect(
      YjsDocumentStore.save(
        "user-a",
        "document-a" as never,
        new Uint8Array([1]),
        new Uint8Array([1]),
        false
      )
    ).rejects.toThrow("Failed to persist local Yjs document cache.");
  });

  it("keeps large snapshots measurable without truncating their bytes", async () => {
    const update = new Uint8Array(1024 * 1024);
    const stateVector = new Uint8Array([1, 2, 3]);

    await YjsDocumentStore.save(
      "user-a",
      "large-document" as never,
      update,
      stateVector,
      false
    );

    await expect(YjsDocumentStore.estimate("user-a")).resolves.toEqual({
      totalSize: update.byteLength + stateVector.byteLength,
      count: 1,
    });
  });
});
