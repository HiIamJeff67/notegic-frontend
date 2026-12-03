import { BlockPackDocument } from "@packages/api/local/schemas/blockPackDocument.schema";
import type { DriverDB } from "@sidecar/db";
import type Database from "better-sqlite3";
import { eq } from "drizzle-orm";

export type BlockPackDocumentRow = {
  blockPackId: string;
  update: Uint8Array;
  stateVector: Uint8Array;
  needsFlush: boolean;
  updatedAt: Date;
};

export const initializeBlockPackDocuments = (sqlite: Database.Database) => {
  // These triggers are native-only; Web keeps its IndexedDB document store.
  sqlite.exec(`
    CREATE TRIGGER IF NOT EXISTS desktop_block_pack_document_insert
    AFTER INSERT ON BlockPackTable BEGIN
      INSERT INTO BlockPackDocumentTable
        (block_pack_id, document_update, state_vector, needs_flush, updated_at)
      VALUES (NEW.id, x'0000', x'00', 0, NEW.updated_at * 1000)
      ON CONFLICT(block_pack_id) DO NOTHING;
    END;
  `);

  for (const event of ["INSERT", "UPDATE"]) {
    sqlite.exec(`
      CREATE TRIGGER IF NOT EXISTS desktop_item_block_pack_${event.toLowerCase()}
      AFTER ${event} ON ItemTable WHEN NEW.type = 'BlockPack' BEGIN
        INSERT INTO BlockPackTable
          (id, parent_sub_shelf_id, name, deleted_at, updated_at, created_at)
        VALUES (NEW.id, NEW.parent_sub_shelf_id, NEW.name, NEW.deleted_at, NEW.updated_at, NEW.created_at)
        ON CONFLICT(id) DO UPDATE SET
          parent_sub_shelf_id = excluded.parent_sub_shelf_id,
          name = excluded.name, deleted_at = excluded.deleted_at,
          updated_at = excluded.updated_at;
      END;
    `);
  }

  sqlite.exec(`
    CREATE TRIGGER IF NOT EXISTS desktop_item_block_pack_delete
    AFTER DELETE ON ItemTable WHEN OLD.type = 'BlockPack' BEGIN
      DELETE FROM BlockPackTable WHERE id = OLD.id;
    END;
  `);
};

export const saveBlockPackDocument = (
  db: DriverDB,
  document: BlockPackDocumentRow
) => {
  const values = {
    snapshot: document.update,
    stateVector: document.stateVector,
    needsFlush: document.needsFlush,
    updatedAt: document.updatedAt,
  };
  db.insert(BlockPackDocument)
    .values({ blockPackId: document.blockPackId, ...values })
    .onConflictDoUpdate({ target: BlockPackDocument.blockPackId, set: values })
    .run();
};

export const readBlockPackDocument = (
  db: DriverDB,
  blockPackId: string
): BlockPackDocumentRow | undefined => {
  const row = db
    .select()
    .from(BlockPackDocument)
    .where(eq(BlockPackDocument.blockPackId, blockPackId))
    .get();

  if (!row) return undefined;

  return {
    blockPackId: row.blockPackId,
    update: row.snapshot,
    stateVector: row.stateVector,
    needsFlush: row.needsFlush,
    updatedAt: row.updatedAt,
  };
};
