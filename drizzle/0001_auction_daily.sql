CREATE TABLE `auction_daily` (
	`config_key` text NOT NULL,
	`count` integer NOT NULL,
	`day` integer NOT NULL,
	`lowest` real NOT NULL,
	PRIMARY KEY(`config_key`, `day`)
);
