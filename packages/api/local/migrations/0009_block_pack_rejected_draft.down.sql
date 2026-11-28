INSERT INTO BlockPackRejectedDraftUpdownBackup SELECT block_pack_id, rejected_update FROM BlockPackDocumentTable WHERE rejected_update IS NOT NULL ON CONFLICT(block_pack_id) DO UPDATE SET rejected_update=excluded.rejected_update;
--> statement-breakpoint
ALTER TABLE BlockPackDocumentTable DROP COLUMN rejected_update;
