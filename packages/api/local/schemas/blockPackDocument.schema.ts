import { relations } from "drizzle-orm";
import {
  customType,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";
import { BlockPack } from "@api/local/schemas/blockPack.schema";

const binary = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "blob",
  fromDriver: value => Uint8Array.from(value),
});

export const BlockPackDocument = sqliteTable("BlockPackDocumentTable", {
  blockPackId: text("block_pack_id")
    .primaryKey()
    .references(() => BlockPack.id, {
      onUpdate: "cascade",
      onDelete: "cascade",
    }),
  snapshot: binary("document_update").notNull(),
  stateVector: binary("state_vector").notNull(),
  rejectedSnapshot: binary("rejected_update"),
  needsFlush: integer("needs_flush", { mode: "boolean" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const BlockPackDocumentRelations = relations(
  BlockPackDocument,
  ({ one }) => ({
    blockPack: one(BlockPack, {
      fields: [BlockPackDocument.blockPackId],
      references: [BlockPack.id],
    }),
  })
);
