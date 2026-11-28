CREATE TABLE IF NOT EXISTS `BlockPackDocumentTable` (
  `block_pack_id` text PRIMARY KEY NOT NULL,
  `document_update` blob NOT NULL,
  `state_vector` blob NOT NULL,
  `byte_size` integer NOT NULL,
  `needs_flush` integer NOT NULL,
  `updated_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `BlockPackDocumentTable` RENAME TO `BlockPackDocumentUpdownBackup`;
--> statement-breakpoint
CREATE TABLE `BlockPackDocumentTable` (
	`block_pack_id` text PRIMARY KEY NOT NULL,
	`document_update` blob NOT NULL,
	`state_vector` blob NOT NULL,
	`needs_flush` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`block_pack_id`) REFERENCES `BlockPackTable`(`id`) ON UPDATE cascade ON DELETE cascade
);
--> statement-breakpoint
INSERT OR IGNORE INTO `BlockPackTable`
  (`id`, `parent_sub_shelf_id`, `name`, `deleted_at`, `updated_at`, `created_at`)
SELECT `id`, `parent_sub_shelf_id`, `name`, `deleted_at`, `updated_at`, `created_at`
FROM `ItemTable` WHERE `type` = 'BlockPack';
--> statement-breakpoint
INSERT INTO `BlockPackDocumentTable`
  (`block_pack_id`, `document_update`, `state_vector`, `needs_flush`, `updated_at`)
SELECT p.`id`, coalesce(b.`document_update`, x'0000'),
  coalesce(b.`state_vector`, x'00'), coalesce(b.`needs_flush`, 0),
  coalesce(b.`updated_at`, p.`updated_at` * 1000)
FROM `BlockPackTable` p
LEFT JOIN `BlockPackDocumentUpdownBackup` b ON b.`block_pack_id` = p.`id`;
