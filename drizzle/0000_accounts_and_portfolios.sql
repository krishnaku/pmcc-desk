CREATE TABLE `broker_accounts` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`nickname` text NOT NULL,
	`brokerage_label` text,
	`masked_reference` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `broker_accounts_public_id_unique` ON `broker_accounts` (`public_id`);--> statement-breakpoint
CREATE INDEX `broker_accounts_owner_idx` ON `broker_accounts` (`owner_id`);--> statement-breakpoint
CREATE TABLE `portfolios` (
	`id` integer PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`account_id` integer NOT NULL,
	`name` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `broker_accounts`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `portfolios_public_id_unique` ON `portfolios` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `portfolios_account_name_unique` ON `portfolios` (`account_id`,`name`);