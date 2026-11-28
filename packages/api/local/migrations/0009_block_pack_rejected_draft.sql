ALTER TABLE BlockPackDocumentTable ADD COLUMN rejected_update blob;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS BlockPackRejectedDraftUpdownBackup (block_pack_id text PRIMARY KEY NOT NULL, rejected_update blob NOT NULL);
--> statement-breakpoint
UPDATE BlockPackDocumentTable SET rejected_update = (SELECT rejected_update FROM BlockPackRejectedDraftUpdownBackup b WHERE b.block_pack_id = BlockPackDocumentTable.block_pack_id);
--> statement-breakpoint
DELETE FROM BlockPackRejectedDraftUpdownBackup WHERE block_pack_id IN (SELECT block_pack_id FROM BlockPackDocumentTable);
