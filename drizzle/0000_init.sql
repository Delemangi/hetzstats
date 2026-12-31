CREATE TABLE `auction_prices` (
	`at` integer NOT NULL,
	`price` real NOT NULL,
	`server_id` integer NOT NULL,
	PRIMARY KEY(`server_id`, `at`)
);
--> statement-breakpoint
CREATE TABLE `auction_servers` (
	`bandwidth` integer NOT NULL,
	`config_key` text NOT NULL,
	`cpu` text NOT NULL,
	`cpu_count` integer NOT NULL,
	`cpu_slug` text NOT NULL,
	`datacenter` text NOT NULL,
	`drops` integer DEFAULT 0 NOT NULL,
	`ecc` integer NOT NULL,
	`first_price` real NOT NULL,
	`first_seen` integer NOT NULL,
	`fixed` integer NOT NULL,
	`gpu` text,
	`hdd` text NOT NULL,
	`hdd_gb` integer NOT NULL,
	`id` integer PRIMARY KEY NOT NULL,
	`inic` integer NOT NULL,
	`ipv4_price` real NOT NULL,
	`left_at` integer,
	`location` text NOT NULL,
	`missing_since` integer,
	`next_drop_at` integer,
	`nvme` text NOT NULL,
	`nvme_gb` integer NOT NULL,
	`price` real NOT NULL,
	`price_since` integer NOT NULL,
	`price_usd` real NOT NULL,
	`ram_gb` integer NOT NULL,
	`sata` text NOT NULL,
	`sata_gb` integer NOT NULL,
	`setup` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auction_left_idx` ON `auction_servers` (`left_at`);--> statement-breakpoint
CREATE INDEX `auction_cpu_idx` ON `auction_servers` (`cpu_slug`,`left_at`);--> statement-breakpoint
CREATE TABLE `auction_stats` (
	`count` integer NOT NULL,
	`dimension` text NOT NULL,
	`hour` integer NOT NULL,
	`key` text NOT NULL,
	`max` real NOT NULL,
	`median` real NOT NULL,
	`min` real NOT NULL,
	`p25` real NOT NULL,
	`p75` real NOT NULL,
	`per_ram_gb` real NOT NULL,
	`per_storage_tb` real,
	PRIMARY KEY(`dimension`, `key`, `hour`)
);
--> statement-breakpoint
CREATE TABLE `changes` (
	`at` integer NOT NULL,
	`field` text NOT NULL,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`location` text NOT NULL,
	`new_value` real,
	`old_value` real,
	`product_id` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `changes_product_idx` ON `changes` (`product_id`,`field`,`at`);--> statement-breakpoint
CREATE INDEX `changes_at_idx` ON `changes` (`at`);--> statement-breakpoint
CREATE TABLE `offers` (
	`available` integer,
	`deprecated` integer DEFAULT 0 NOT NULL,
	`first_seen` integer NOT NULL,
	`listed` integer DEFAULT 1 NOT NULL,
	`location` text NOT NULL,
	`price_hourly` real,
	`price_monthly` real,
	`price_monthly_usd` real,
	`product_id` text NOT NULL,
	`recommended` integer DEFAULT 0 NOT NULL,
	`setup` real DEFAULT 0 NOT NULL,
	`traffic_price` real,
	`traffic_tb` real,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`product_id`, `location`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`first_seen` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`retired_at` integer,
	`specs` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `source_gaps` (
	`from` integer NOT NULL,
	`source` text NOT NULL,
	`to` integer NOT NULL,
	PRIMARY KEY(`source`, `from`)
);
--> statement-breakpoint
CREATE TABLE `sources` (
	`failures` integer DEFAULT 0 NOT NULL,
	`items` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`last_error_at` integer,
	`last_ok_at` integer,
	`name` text PRIMARY KEY NOT NULL,
	`shrinks` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tax_rates` (
	`code` text PRIMARY KEY NOT NULL,
	`country` text NOT NULL,
	`rate` real NOT NULL
);
