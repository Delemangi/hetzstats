CREATE TABLE `push_alerts` (
	`auth` text NOT NULL,
	`created_at` integer NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`query` text NOT NULL,
	PRIMARY KEY(`endpoint`, `query`)
);
