import type { UUID } from "crypto";

export interface BlockPackYjsDocumentCacheContent {
  blockPackId: UUID;
  update: Uint8Array;
  stateVector: Uint8Array;
  byteSize: number;
  needsFlush: boolean;
  updatedAt: Date;
}

export interface BlockPackYjsDocumentCache {
  header: {
    totalSize: number;
  };
  contents: BlockPackYjsDocumentCacheContent[];
}

export interface BlockPackYjsRejectedDraft {
  blockPackId: UUID;
  update: Uint8Array;
  byteSize: number;
  createdAt: Date;
}

export interface BlockPackYjsRejectedDraftCache {
  header: {
    totalSize: number;
  };
  contents: BlockPackYjsRejectedDraft[];
}
