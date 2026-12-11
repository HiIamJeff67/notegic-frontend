import type {
  BlockPackYjsDocumentCache,
  BlockPackYjsRejectedDraftCache,
} from "@lib/blockpack/types/blockPackYjsCache.type";
import type {
  ImageContent,
  ImageInfo,
  ImageThumbnailInfo,
} from "@lib/types/imageInfo.type";
import type { UUID } from "crypto";
import {
  clear,
  del,
  delMany,
  entries,
  get,
  getMany,
  keys,
  set,
  setMany,
  update,
} from "idb-keyval";
import type { MaterialAttachmentCache } from "@lib/storage/materialAttachmentCache.type";

export enum IndexedDBKey {
  backgroundImageThumbnails = "backgroundImageThumbnails",
  backgroundImages = "backgroundImages",
  blockPackYjsDocuments = "blockPackYjsDocuments",
  blockPackYjsRejectedDrafts = "blockPackYjsRejectedDrafts",
  currentBackgroundImage = "currentBackgroundImage",
  currentProfileCoverBackgroundImageId = "currentProfileCoverBackgroundImageId",
  materialAttachments = "materialAttachments",
}

export interface IndexedDBItem {
  [IndexedDBKey.backgroundImageThumbnails]: ImageThumbnailInfo | null;
  [IndexedDBKey.backgroundImages]: ImageInfo | null;
  [IndexedDBKey.blockPackYjsDocuments]: BlockPackYjsDocumentCache | null;
  [IndexedDBKey.blockPackYjsRejectedDrafts]: BlockPackYjsRejectedDraftCache | null;
  [IndexedDBKey.currentBackgroundImage]: ImageContent | null;
  [IndexedDBKey.currentProfileCoverBackgroundImageId]: UUID | null;
  [IndexedDBKey.materialAttachments]: MaterialAttachmentCache | null;
}

export class IndexedDB {
  private static readonly IndexedDBPrefix = "notegic_";

  private static getIndexedDBKey(key: IndexedDBKey, publicId?: string): string {
    if (publicId !== undefined) {
      return this.IndexedDBPrefix + publicId.toString() + "_" + key;
    }
    return this.IndexedDBPrefix + key;
  }

  static isIndexedDBAvailable = (): boolean => {
    try {
      const testKey = "__test__";
      set(testKey, "test");
      del(testKey);
      return true;
    } catch {
      console.error(`The indexedDB is not available`);
      return false;
    }
  };

  static getItemByKey = async <K extends IndexedDBKey>(
    key: K,
    publicId?: string
  ): Promise<IndexedDBItem[K] | null> => {
    if (!this.isIndexedDBAvailable()) return null;

    try {
      const indexedDBKey = this.getIndexedDBKey(key, publicId);
      const result = await get(indexedDBKey);
      return result === undefined ? null : (result as IndexedDBItem[K] | null);
    } catch (error) {
      console.error(
        `Failed to get indexedDB item with key of "${key}":`,
        error
      );
      return null;
    }
  };

  static getItemsByKeys = async <K extends IndexedDBKey>(
    keys: K[],
    publicId?: string
  ): Promise<IndexedDBItem[K][] | null> => {
    if (!this.isIndexedDBAvailable()) return null;

    try {
      const indexedDBKeys = keys.map(key =>
        this.getIndexedDBKey(key, publicId)
      );
      const result = await getMany(indexedDBKeys);
      return result === undefined
        ? null
        : (result as IndexedDBItem[K][] | null);
    } catch (error) {
      console.error(
        `Failed to get indexedDB items with keys of "${keys}":`,
        error
      );
      return null;
    }
  };

  static getAllItems = async (): Promise<Partial<IndexedDBItem>> => {
    // A recovery backup must fail rather than silently export an empty cache.
    const result = {} as Partial<IndexedDBItem>;
    const allEntries = await entries();
    allEntries.forEach(([key, value]) => {
      if (typeof key === "string" && key.startsWith(this.IndexedDBPrefix)) {
        const cleanKey = key.slice(this.IndexedDBPrefix.length) as IndexedDBKey;
        result[cleanKey] = value;
      }
    });
    return result;
  };

  static getUnresolvedYjsUpdateCount = async (): Promise<number> => {
    const documentSuffix = `_${IndexedDBKey.blockPackYjsDocuments}`;
    const rejectedDraftSuffix = `_${IndexedDBKey.blockPackYjsRejectedDrafts}`;
    const cacheKeys = (await keys()).filter(
      (key): key is string =>
        typeof key === "string" &&
        key.startsWith(this.IndexedDBPrefix) &&
        (key ===
          `${this.IndexedDBPrefix}${IndexedDBKey.blockPackYjsDocuments}` ||
          key ===
            `${this.IndexedDBPrefix}${IndexedDBKey.blockPackYjsRejectedDrafts}` ||
          key.endsWith(documentSuffix) ||
          key.endsWith(rejectedDraftSuffix))
    );
    const caches = await getMany(cacheKeys);
    let pendingCount = 0;

    cacheKeys.forEach((key, index) => {
      const cache = caches[index];
      if (cache === undefined || cache === null) {
        throw new Error(`Failed to read IndexedDB cache "${key}".`);
      }
      const isDocumentCache =
        key ===
          `${this.IndexedDBPrefix}${IndexedDBKey.blockPackYjsDocuments}` ||
        key.endsWith(documentSuffix);
      if (isDocumentCache) {
        const documentCache = cache as BlockPackYjsDocumentCache;
        if (!Array.isArray(documentCache.contents)) {
          throw new Error(`Invalid Yjs document cache "${key}".`);
        }
        for (const content of documentCache.contents) {
          if (typeof content.needsFlush !== "boolean") {
            throw new Error(`Invalid Yjs document state in cache "${key}".`);
          }
          if (content.needsFlush) pendingCount += 1;
        }
      } else {
        const rejectedDraftCache = cache as BlockPackYjsRejectedDraftCache;
        if (!Array.isArray(rejectedDraftCache.contents)) {
          throw new Error(`Invalid Yjs rejected-draft cache "${key}".`);
        }
        pendingCount += rejectedDraftCache.contents.length;
      }
    });

    return pendingCount;
  };

  static hasItem = async <K extends IndexedDBKey>(
    key: K,
    publicId?: string
  ): Promise<boolean> => {
    if (!this.isIndexedDBAvailable()) return false;

    const item = await this.getItemByKey(key, publicId);
    return item !== null && item !== undefined;
  };

  static setItem = async <K extends IndexedDBKey>(
    key: K,
    value: IndexedDBItem[K],
    publicId?: string
  ): Promise<boolean> => {
    if (!this.isIndexedDBAvailable()) return false;

    try {
      const indexedDBKey = this.getIndexedDBKey(key, publicId);
      await set(indexedDBKey, value);
      return true;
    } catch (error) {
      console.error(
        `Failed to set indexedDB item with key of "${key}":`,
        error
      );
      return false;
    }
  };

  static updateItem = async <K extends IndexedDBKey>(
    key: K,
    updater: (value: IndexedDBItem[K] | undefined) => IndexedDBItem[K],
    publicId?: string
  ): Promise<boolean> => {
    if (!this.isIndexedDBAvailable()) return false;

    try {
      await update(
        this.getIndexedDBKey(key, publicId),
        updater as (value: unknown) => unknown
      );
      return true;
    } catch (error) {
      console.error(
        `Failed to update indexedDB item with key of "${key}":`,
        error
      );
      return false;
    }
  };

  static setItems = async (
    items: Partial<IndexedDBItem>,
    publicId?: string
  ): Promise<boolean> => {
    if (!this.isIndexedDBAvailable()) return false;

    try {
      const entriesArr: [string, any][] = Object.entries(items)
        .filter(([_, value]) => value !== undefined)
        .map(([key, value]) => [
          this.getIndexedDBKey(key as IndexedDBKey, publicId),
          value,
        ]);
      await setMany(entriesArr);
      return true;
    } catch (error) {
      console.error("Failed to set multiple indexedDB items:", error);
      return false;
    }
  };

  static removeItem = async <K extends IndexedDBKey>(
    key: K,
    publicId?: string
  ): Promise<boolean> => {
    if (!this.isIndexedDBAvailable()) return false;

    try {
      const indexedDBKey = this.getIndexedDBKey(key, publicId);
      await del(indexedDBKey);
      return true;
    } catch (error) {
      console.error(
        `Failed to remove indexedDB item with key of "${key}":`,
        error
      );
      return false;
    }
  };

  static removeItems = async <K extends IndexedDBKey>(
    keysArr: K[],
    publicId?: string
  ): Promise<boolean> => {
    if (!this.isIndexedDBAvailable()) return false;

    try {
      const indexedDBKeys = keysArr.map(key =>
        this.getIndexedDBKey(key, publicId)
      );
      await delMany(indexedDBKeys);
      return true;
    } catch (error) {
      console.error("Failed to remove indexedDB items:", error);
      return false;
    }
  };

  static ensureItem = async <K extends IndexedDBKey>(
    key: K,
    value: IndexedDBItem[K] | null | undefined,
    publicId?: string
  ): Promise<boolean> => {
    if (!this.isIndexedDBAvailable()) return false;
    else if (!value) return false;

    try {
      this.removeItem(key, publicId);
      this.setItem(key, value, publicId);
      return true;
    } catch (error) {
      console.debug(`Failed to ensure indexedDB item "${key}":`, error);
      return false;
    }
  };

  static ensureItems = async (
    items: Partial<IndexedDBItem>,
    publicId?: string
  ): Promise<number> => {
    if (!this.isIndexedDBAvailable()) return 0;

    let count = 0;
    Object.entries(items).forEach(async ([key, value]) => {
      if (value !== undefined) {
        count += (await this.ensureItem(key as IndexedDBKey, value, publicId))
          ? 1
          : 0;
      }
    });
    return count;
  };

  static clearAllItems = async (): Promise<boolean> => {
    if (!this.isIndexedDBAvailable()) return false;

    try {
      await clear();
      return true;
    } catch (error) {
      console.error("Failed to clear all indexedDB items:", error);
      return false;
    }
  };
}
