DROP TRIGGER IF EXISTS desktop_block_pack_document_insert;
--> statement-breakpoint
DROP TRIGGER IF EXISTS desktop_item_block_pack_insert;
--> statement-breakpoint
DROP TRIGGER IF EXISTS desktop_item_block_pack_update;
--> statement-breakpoint
DROP TRIGGER IF EXISTS desktop_item_block_pack_delete;
--> statement-breakpoint
CREATE TABLE __legacy_BlockPackDocument (
  block_pack_id text PRIMARY KEY NOT NULL,
  document_update blob NOT NULL,
  state_vector blob NOT NULL,
  byte_size integer NOT NULL,
  needs_flush integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
INSERT INTO __legacy_BlockPackDocument
SELECT block_pack_id, document_update, state_vector,
  length(document_update) + length(state_vector), needs_flush, updated_at
FROM BlockPackDocumentUpdownBackup;
--> statement-breakpoint
INSERT INTO __legacy_BlockPackDocument
SELECT block_pack_id, document_update, state_vector,
  length(document_update) + length(state_vector), needs_flush, updated_at
FROM BlockPackDocumentTable WHERE true
ON CONFLICT(block_pack_id) DO UPDATE SET
  document_update = excluded.document_update,
  state_vector = excluded.state_vector,
  byte_size = excluded.byte_size,
  needs_flush = excluded.needs_flush,
  updated_at = excluded.updated_at;
--> statement-breakpoint
DROP TABLE BlockPackDocumentTable;
--> statement-breakpoint
DROP TABLE BlockPackDocumentUpdownBackup;
--> statement-breakpoint
ALTER TABLE __legacy_BlockPackDocument RENAME TO BlockPackDocumentTable;
