import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/** A class's whole state is one JSON document keyed by its code. */
export const classes = sqliteTable('classes', {
	code: text('code').primaryKey(),
	doc: text('doc').notNull(),
	updatedAt: integer('updated_at').notNull()
});

/** One row per class that has muted a question and not yet been reviewed. */
export const flags = sqliteTable(
	'flags',
	{
		course: text('course').notNull(),
		questionId: text('question_id').notNull(),
		classCode: text('class_code').notNull(),
		createdAt: integer('created_at').notNull()
	},
	(t) => [primaryKey({ columns: [t.course, t.questionId, t.classCode] })]
);
