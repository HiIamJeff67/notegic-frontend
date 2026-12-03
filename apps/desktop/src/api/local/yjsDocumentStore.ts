import { LocalDatabaseClientExceptions } from "@packages/api/exceptions/client/localDatabase.exception";
import { NotegicLocalDatabaseError } from "@packages/api/exceptions/errors/localDatabase.error";
import type { Client } from "@packages/api/local/client";
import { BlockPackDocument } from "@packages/api/local/schemas";
import type { BlockPackDocumentStore } from "@packages/lib/blockpack/interfaces/blockPackDocumentStore.interface";
import type { UUID } from "crypto";
import { eq } from "drizzle-orm";
import * as Y from "yjs";
import { readBlockPackDocument } from "@/api/local/blockPackDocument";

export const blockPackDocumentSessionKey = (id: string) =>
  `notegic.blockPack.document.${id}`;

export class YjsDocumentStore implements BlockPackDocumentStore {
  constructor(
    private readonly options: {
      client: Client;
      ownerPublicId: string;
      commit: (operation: () => Promise<void>) => Promise<void>;
      onLoadFailure: (error: unknown) => void;
    }
  ) {}

  async load(owner: string | null, id: UUID) {
    this.assertOwner(owner);
    try {
      const row = await readBlockPackDocument(this.options.client, owner, id);
      return {
        update: row.snapshot,
        stateVector: row.stateVector,
        needsFlush: row.needsFlush,
      };
    } catch (error) {
      this.options.onLoadFailure(error);
      throw error;
    }
  }

  save(
    owner: string | null,
    id: UUID,
    update: Uint8Array,
    _vector: Uint8Array,
    needsFlush: boolean
  ) {
    return this.options
      .commit(() =>
        this.options.client.transaction(async tx => {
          this.assertOwner(owner);
          const current = await readBlockPackDocument(tx, owner, id);
          if (needsFlush && !current.editable)
            throw new NotegicLocalDatabaseError(
              LocalDatabaseClientExceptions.NotPermitted()
            );
          const snapshot = Y.mergeUpdates([current.snapshot, update]);
          await tx
            .update(BlockPackDocument)
            .set({
              snapshot,
              stateVector: Y.encodeStateVectorFromUpdate(snapshot),
              needsFlush,
              updatedAt: new Date(),
            })
            .where(eq(BlockPackDocument.blockPackId, id))
            .run();
        })
      )
      .then(() => {
        try {
          sessionStorage.removeItem(blockPackDocumentSessionKey(id));
        } catch {
          /* A browser-storage cleanup must not fail a committed SQLite save. */
        }
      })
      .catch(error => {
        try {
          let binary = "";
          for (const byte of update) binary += String.fromCharCode(byte);
          sessionStorage.setItem(blockPackDocumentSessionKey(id), btoa(binary));
        } catch {
          /* The session fallback must not hide the durable write failure. */
        }
        throw error;
      });
  }

  remove(owner: string | null, id: UUID) {
    return this.options.commit(() =>
      this.options.client.transaction(async tx => {
        this.assertOwner(owner);
        await readBlockPackDocument(tx, owner, id);
        await tx
          .update(BlockPackDocument)
          .set({
            snapshot: new Uint8Array([0, 0]),
            stateVector: new Uint8Array([0]),
            needsFlush: false,
            updatedAt: new Date(),
          })
          .where(eq(BlockPackDocument.blockPackId, id))
          .run();
      })
    );
  }

  saveRejectedDraft(
    owner: string | null,
    id: UUID,
    rejectedSnapshot: Uint8Array
  ) {
    return this.options.commit(() =>
      this.options.client.transaction(async tx => {
        this.assertOwner(owner);
        await readBlockPackDocument(tx, owner, id);
        await tx
          .update(BlockPackDocument)
          .set({ rejectedSnapshot, updatedAt: new Date() })
          .where(eq(BlockPackDocument.blockPackId, id))
          .run();
      })
    );
  }

  private assertOwner(owner: string | null): asserts owner is string {
    if (owner !== this.options.ownerPublicId)
      throw new NotegicLocalDatabaseError(
        LocalDatabaseClientExceptions.NotPermitted()
      );
  }
}
