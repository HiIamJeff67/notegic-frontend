import type { UUID } from "crypto";

export interface BlockPackDocumentStore {
  load: (
    owner: string | null,
    id: UUID
  ) => Promise<{
    update: Uint8Array;
    stateVector: Uint8Array;
    needsFlush: boolean;
  } | null>;
  save: (
    owner: string | null,
    id: UUID,
    update: Uint8Array,
    stateVector: Uint8Array,
    needsFlush: boolean
  ) => Promise<void>;
  /** Removes collaboration content while preserving any platform-required record. */
  remove: (owner: string | null, id: UUID) => Promise<void>;
  saveRejectedDraft: (
    owner: string | null,
    id: UUID,
    update: Uint8Array
  ) => Promise<void>;
}
