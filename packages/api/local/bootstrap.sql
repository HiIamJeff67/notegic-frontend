CREATE TABLE `BlockPackTable` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_sub_shelf_id` text NOT NULL,
	`name` text DEFAULT 'undefined' NOT NULL,
	`icon` text,
	`header_background_url` text,
	`block_count` integer DEFAULT 0 NOT NULL,
	`deleted_at` integer,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.044Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.044Z"' NOT NULL,
	FOREIGN KEY (`parent_sub_shelf_id`) REFERENCES `SubShelfTable`(`id`) ON UPDATE cascade ON DELETE cascade
);

CREATE INDEX `block_pack_parent_sub_shelf_idx` ON `BlockPackTable` (`parent_sub_shelf_id`);
CREATE TABLE `BlockPackDocumentTable` (
	`block_pack_id` text PRIMARY KEY NOT NULL,
	`document_update` blob NOT NULL,
	`state_vector` blob NOT NULL,
	`rejected_update` blob,
	`needs_flush` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`block_pack_id`) REFERENCES `BlockPackTable`(`id`) ON UPDATE cascade ON DELETE cascade
);

CREATE TABLE `ItemTable` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_sub_shelf_id` text NOT NULL,
	`root_shelf_id` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`type` text NOT NULL,
	`deleted_at` integer,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.083Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.083Z"' NOT NULL,
	FOREIGN KEY (`parent_sub_shelf_id`) REFERENCES `SubShelfTable`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`root_shelf_id`) REFERENCES `RootShelfTable`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `item_parent_sub_shelf_idx` ON `ItemTable` (`parent_sub_shelf_id`);
CREATE INDEX `item_root_shelf_idx` ON `ItemTable` (`root_shelf_id`);
CREATE TABLE `MaterialTable` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_sub_shelf_id` text NOT NULL,
	`root_shelf_id` text NOT NULL,
	`name` text DEFAULT 'undefined' NOT NULL,
	`size` integer DEFAULT 0 NOT NULL,
	`content_type` text DEFAULT 'text/plain' NOT NULL,
	`parse_media_type` text DEFAULT '' NOT NULL,
	`object_key` text DEFAULT '' NOT NULL,
	`deleted_at` integer,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.167Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.167Z"' NOT NULL,
	FOREIGN KEY (`parent_sub_shelf_id`) REFERENCES `SubShelfTable`(`id`) ON UPDATE cascade ON DELETE cascade,
	FOREIGN KEY (`root_shelf_id`) REFERENCES `RootShelfTable`(`id`) ON UPDATE cascade ON DELETE cascade
);

CREATE INDEX `material_parent_sub_shelf_idx` ON `MaterialTable` (`parent_sub_shelf_id`);
CREATE INDEX `material_root_shelf_idx` ON `MaterialTable` (`root_shelf_id`);
CREATE TABLE `RootShelfTable` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'undefined' NOT NULL,
	`sub_shelf_count` integer DEFAULT 0 NOT NULL,
	`item_count` integer DEFAULT 0 NOT NULL,
	`last_analyzed_count` integer DEFAULT '"2026-11-25T04:27:47.050Z"' NOT NULL,
	`deleted_at` integer,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.050Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.050Z"' NOT NULL
);

CREATE TABLE `RoutineTable` (
	`id` text PRIMARY KEY NOT NULL,
	`station_id` text NOT NULL,
	`title` text DEFAULT 'undefined' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`phase` text,
	`definition_version` integer DEFAULT 1 NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`is_pinned` integer DEFAULT false NOT NULL,
	`has_custom_schedule` integer DEFAULT false NOT NULL,
	`scheduled_start_at` integer DEFAULT '"2026-11-25T04:27:47.077Z"' NOT NULL,
	`scheduled_end_at` integer DEFAULT '"2026-11-25T04:27:47.077Z"' NOT NULL,
	`period` text,
	`timezone` text DEFAULT 'UTC' NOT NULL,
	`timeout_seconds` integer DEFAULT 300 NOT NULL,
	`deleted_at` integer,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.077Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.077Z"' NOT NULL,
	FOREIGN KEY (`station_id`) REFERENCES `StationTable`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `routine_station_idx` ON `RoutineTable` (`station_id`);
CREATE TABLE `RoutinesToItemsTable` (
	`routine_id` text NOT NULL,
	`item_id` text NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.077Z"' NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `RoutineTable`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`item_id`) REFERENCES `ItemTable`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `routines_to_items_routine_idx` ON `RoutinesToItemsTable` (`routine_id`);
CREATE INDEX `routines_to_items_item_idx` ON `RoutinesToItemsTable` (`item_id`);
CREATE TABLE `RoutinesToTags` (
	`routine_id` text NOT NULL,
	`tag_id` text NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.077Z"' NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `RoutineTable`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tag_id`) REFERENCES `RoutineTag`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `routines_to_tags_routine_idx` ON `RoutinesToTags` (`routine_id`);
CREATE INDEX `routines_to_tags_tag_idx` ON `RoutinesToTags` (`tag_id`);
CREATE TABLE `RoutinesToTasksTable` (
	`routine_id` text NOT NULL,
	`task_id` text NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `RoutineTable`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`task_id`) REFERENCES `RoutineTaskTable`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `routines_to_tasks_routine_idx` ON `RoutinesToTasksTable` (`routine_id`);
CREATE INDEX `routines_to_tasks_task_idx` ON `RoutinesToTasksTable` (`task_id`);
CREATE TABLE `RoutineTag` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_public_id` text,
	`name` text DEFAULT 'undefined' NOT NULL,
	`color` text(7) DEFAULT '#FFFFFF' NOT NULL,
	`icon` text,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.077Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.077Z"' NOT NULL,
	FOREIGN KEY (`owner_public_id`) REFERENCES `UserTable`(`public_id`) ON UPDATE no action ON DELETE no action
);

CREATE TABLE `RoutineTaskTable` (
	`id` text PRIMARY KEY NOT NULL,
	`routine_id` text NOT NULL,
	`kind` text DEFAULT 'Action' NOT NULL,
	`x` real DEFAULT 0 NOT NULL,
	`y` real DEFAULT 0 NOT NULL,
	`title` text DEFAULT 'undefined' NOT NULL,
	`payload` text NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`max_attempts` integer DEFAULT 1 NOT NULL,
	`previous_routine_task_ids` text DEFAULT '[]' NOT NULL,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `RoutineTable`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `routine_task_routine_idx` ON `RoutineTaskTable` (`routine_id`);
CREATE TABLE `RoutineDependencyTable` (
	`routine_task_id` text NOT NULL,
	`previous_routine_task_id` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`progress` integer DEFAULT 0 NOT NULL,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.169Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.169Z"' NOT NULL,
	PRIMARY KEY(`routine_task_id`, `previous_routine_task_id`),
	FOREIGN KEY (`routine_task_id`) REFERENCES `RoutineTaskTable`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`previous_routine_task_id`) REFERENCES `RoutineTaskTable`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE INDEX `routine_dependency_idx_previous_routine_task_id` ON `RoutineDependencyTable` (`previous_routine_task_id`);
CREATE TABLE `RoutineTaskDependencyGraphDraftTable` (
	`routine_id` text PRIMARY KEY NOT NULL,
	`nodes` text DEFAULT '[]' NOT NULL,
	`edges` text DEFAULT '[]' NOT NULL,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.170Z"' NOT NULL,
	FOREIGN KEY (`routine_id`) REFERENCES `RoutineTable`(`id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE `StationTable` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'undefined' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`icon` text,
	`header_background_url` text,
	`routine_count` integer DEFAULT 0 NOT NULL,
	`deleted_at` integer,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL
);

CREATE TABLE `SubShelfTable` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT 'undefined' NOT NULL,
	`root_shelf_id` text NOT NULL,
	`prev_sub_shelf_id` text,
	`path` text DEFAULT '[]' NOT NULL,
	`deleted_at` integer,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.083Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.083Z"' NOT NULL,
	FOREIGN KEY (`root_shelf_id`) REFERENCES `RootShelfTable`(`id`) ON UPDATE cascade ON DELETE cascade,
	FOREIGN KEY (`prev_sub_shelf_id`) REFERENCES `SubShelfTable`(`id`) ON UPDATE cascade ON DELETE cascade
);

CREATE INDEX `sub_shelf_root_shelf_idx` ON `SubShelfTable` (`root_shelf_id`);
CREATE INDEX `sub_shelf_prev_idx` ON `SubShelfTable` (`prev_sub_shelf_id`);
CREATE TABLE `TestTable` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text DEFAULT 'unknown' NOT NULL,
	`content` text,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.172Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.172Z"' NOT NULL
);

CREATE TABLE `TransactionTable` (
	`sequence` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner_public_id` text NOT NULL,
	`entity_type` text NOT NULL,
	`action_type` text NOT NULL,
	`body` text NOT NULL,
	`affected` text,
	`retry_count` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`depends_on_sequence` integer,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.174Z"' NOT NULL,
	FOREIGN KEY (`owner_public_id`) REFERENCES `UserTable`(`public_id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `transaction_owner_retry_idx` ON `TransactionTable` (`owner_public_id`,`retry_count`);
CREATE TABLE `UserTable` (
	`public_id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`display_name` text NOT NULL,
	`email` text NOT NULL,
	`status` text DEFAULT 'Online' NOT NULL,
	`is_logged_in` integer DEFAULT true NOT NULL,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL
);

CREATE UNIQUE INDEX `UserTable_name_unique` ON `UserTable` (`name`);
CREATE UNIQUE INDEX `UserTable_email_unique` ON `UserTable` (`email`);
CREATE UNIQUE INDEX `user_unique_idx_is_logged_in` ON `UserTable` (`is_logged_in`) WHERE "UserTable"."is_logged_in" = 1;
CREATE TABLE `UserSettingTable` (
	`user_public_id` text PRIMARY KEY NOT NULL,
	`language` text NOT NULL,
	`density` text NOT NULL,
	`start_surface` text NOT NULL,
	`reduce_motion` integer NOT NULL,
	`line_wrap` integer NOT NULL,
	`quick_insert` integer NOT NULL,
	`private_previews` integer NOT NULL,
	`routine_nudges` integer NOT NULL,
	`sync_notifications` integer NOT NULL,
	`quiet_mode` integer NOT NULL,
	`quiet_mode_start_minute` integer NOT NULL,
	`quiet_mode_end_minute` integer NOT NULL,
	FOREIGN KEY (`user_public_id`) REFERENCES `UserTable`(`public_id`) ON UPDATE no action ON DELETE cascade
);

CREATE TABLE `UsersToShelvesTable` (
	`user_public_id` text NOT NULL,
	`root_shelf_id` text NOT NULL,
	`permission` text NOT NULL,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.179Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.179Z"' NOT NULL,
	PRIMARY KEY(`user_public_id`, `root_shelf_id`),
	FOREIGN KEY (`user_public_id`) REFERENCES `UserTable`(`public_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`root_shelf_id`) REFERENCES `RootShelfTable`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `users_to_shelves_root_shelf_idx` ON `UsersToShelvesTable` (`root_shelf_id`);
CREATE UNIQUE INDEX `users_to_shelves_unique_idx_root_shelf_owner` ON `UsersToShelvesTable` (`root_shelf_id`) WHERE "UsersToShelvesTable"."permission" = 'Owner';
CREATE TABLE `UsersToStationsTable` (
	`user_public_id` text NOT NULL,
	`station_id` text NOT NULL,
	`permission` text NOT NULL,
	`updated_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL,
	`created_at` integer DEFAULT '"2026-11-25T04:27:47.076Z"' NOT NULL,
	PRIMARY KEY(`user_public_id`, `station_id`),
	FOREIGN KEY (`user_public_id`) REFERENCES `UserTable`(`public_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`station_id`) REFERENCES `StationTable`(`id`) ON UPDATE no action ON DELETE no action
);

CREATE INDEX `users_to_stations_station_idx` ON `UsersToStationsTable` (`station_id`);
CREATE UNIQUE INDEX `users_to_stations_unique_idx_station_owner` ON `UsersToStationsTable` (`station_id`) WHERE "UsersToStationsTable"."permission" = 'Owner';
