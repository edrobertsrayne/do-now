CREATE TABLE `flags` (
	`course` text NOT NULL,
	`question_id` text NOT NULL,
	`class_code` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `flags_pk` PRIMARY KEY(`course`, `question_id`, `class_code`)
);
