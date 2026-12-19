CREATE TABLE `demo_reset_cutover` (`id` integer PRIMARY KEY NOT NULL);
--> statement-breakpoint
CREATE TABLE `demo_availability` (
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`slot` integer NOT NULL,
	`state` text NOT NULL,
	PRIMARY KEY(`user_id`, `date`, `slot`),
	FOREIGN KEY (`user_id`) REFERENCES `demo_accounts`(`calendar_key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `demo_group_members` (
	`group_id` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`group_id`, `user_id`),
	FOREIGN KEY (`group_id`) REFERENCES `demo_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `demo_accounts`(`calendar_key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `demo_group_members_user_idx` ON `demo_group_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `demo_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`invite_hash` text,
	FOREIGN KEY (`owner_id`) REFERENCES `demo_accounts`(`calendar_key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `demo_groups_invite_hash_unique` ON `demo_groups` (`invite_hash`);--> statement-breakpoint
CREATE INDEX `demo_groups_owner_idx` ON `demo_groups` (`owner_id`);
--> statement-breakpoint
CREATE TRIGGER demo_groups_add_owner
AFTER INSERT ON demo_groups
BEGIN
  INSERT INTO demo_group_members (group_id, user_id) VALUES (NEW.id, NEW.owner_id);
END;
--> statement-breakpoint
