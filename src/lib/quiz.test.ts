import assert from 'node:assert/strict';
import { test } from 'node:test';
import { topicColour } from './palette.ts';
import { quizOrder, quizQuestions } from './quiz.ts';
import type { QuizQuestion } from './quiz.ts';
import type { Bank, ClassState, Question, Skill } from './types.ts';

/** Small deterministic PRNG (mulberry32) for reproducible random tests. */
function seeded(seed: number): () => number {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function makeSkill(
	id: string,
	topic = 'Topic A',
	count = 3,
	status: Question['status'] = 'reviewed',
	title = `Skill ${id}`
): Skill {
	return {
		id,
		title,
		topic,
		specRefs: ['1.1'],
		questions: Array.from({ length: count }, (_, i) => ({
			id: `${id}-q${i}`,
			command: 'State',
			prompt: `Prompt ${id}-${i}`,
			answer: `Answer ${id}-${i}`,
			status
		}))
	};
}

function taught(...ids: string[]): ClassState {
	return {
		lesson: 0,
		skills: Object.fromEntries(
			ids.map((id) => [id, { taughtAt: 0, practices: 0, lastPracticed: 0 }])
		),
		lastUsed: {}
	};
}

function ids(questions: QuizQuestion[]): string[] {
	return questions.map((q) => q.id);
}

/** Assert the ordered list respects the round rule for the given per-skill counts. */
function assertRounds(ordered: { skillId: string }[], counts: Record<string, number>) {
	const longest = Math.max(0, ...Object.values(counts));
	let offset = 0;
	for (let round = 0; round < longest; round++) {
		const active = Object.keys(counts)
			.filter((id) => (counts[id] ?? 0) > round)
			.sort();
		const slice = ordered.slice(offset, offset + active.length);
		assert.equal(slice.length, active.length, `round ${round} size`);
		assert.deepEqual(
			[...new Set(slice.map((q) => q.skillId))].sort(),
			active,
			`round ${round} covers each skill with questions left exactly once`
		);
		offset += active.length;
	}
	assert.equal(offset, ordered.length);
}

test('quizQuestions keeps only taught skills in the chosen topics, in bank order', () => {
	const bank: Bank = {
		skills: [
			makeSkill('s1', 'Topic A', 2),
			makeSkill('s2', 'Topic A', 2), // untaught
			makeSkill('s3', 'Topic B', 2),
			makeSkill('s4', 'Topic A', 1)
		]
	};
	const state = taught('s4', 's1', 's3');
	const result = quizQuestions(bank, state, ['Topic A']);
	assert.deepEqual(ids(result), ['s1-q0', 's1-q1', 's4-q0']);
	assert.deepEqual(
		result.map((q) => q.skillId),
		['s1', 's1', 's4']
	);
});

test('quizQuestions matches topics exactly and case-sensitively, ignoring duplicates and unknowns', () => {
	const bank: Bank = {
		skills: [
			makeSkill('upper', 'Energy', 1),
			makeSkill('lower', 'energy', 1),
			makeSkill('spaced', 'Energy ', 1)
		]
	};
	const state = taught('upper', 'lower', 'spaced');
	const lower = quizQuestions(bank, state, ['energy', 'energy']);
	assert.deepEqual(ids(lower), ['lower-q0']);
	const dupes = quizQuestions(bank, state, ['Energy', 'Energy']);
	assert.deepEqual(ids(dupes), ['upper-q0']);
	assert.deepEqual(quizQuestions(bank, state, ['ENERGY']), []);
	assert.deepEqual(quizQuestions(bank, state, ['Topic Z']), []);
	assert.deepEqual(quizQuestions(bank, state, ['']), []);
});

test('quizQuestions includes draft questions alongside reviewed ones', () => {
	const mixed: Skill = {
		...makeSkill('mixed', 'Topic A', 0),
		questions: [
			{ id: 'r1', command: 'State', prompt: 'p', answer: 'a', status: 'reviewed' },
			{ id: 'd1', command: 'State', prompt: 'p', answer: 'a', status: 'draft' },
			{ id: 'd2', command: 'State', prompt: 'p', answer: 'a', status: 'draft' }
		]
	};
	const bank: Bank = { skills: [mixed, makeSkill('draft-only', 'Topic A', 2, 'draft')] };
	const state = taught('mixed', 'draft-only');
	assert.deepEqual(ids(quizQuestions(bank, state, ['Topic A'])), [
		'r1',
		'd1',
		'd2',
		'draft-only-q0',
		'draft-only-q1'
	]);
});

test('quizQuestions ignores stale state ids and skills with no questions', () => {
	const bank: Bank = {
		skills: [makeSkill('real', 'Topic A', 2), makeSkill('empty', 'Topic A', 0)]
	};
	const state = taught('real', 'empty', 'ghost');
	const result = quizQuestions(bank, state, ['Topic A']);
	assert.deepEqual(ids(result), ['real-q0', 'real-q1']);
});

test('quizQuestions labels questions with skill, topic and whole-bank topic colours', () => {
	const bank: Bank = {
		skills: [
			makeSkill('first', 'First topic', 1),
			makeSkill('second', 'Second topic', 1, 'reviewed', 'Second skill title')
		]
	};
	const state = taught('second');
	const [question] = quizQuestions(bank, state, ['Second topic']);
	assert.ok(question);
	const expected = topicColour(1);
	assert.deepEqual(question, {
		id: 'second-q0',
		skillId: 'second',
		prompt: 'Prompt second-0',
		answer: 'Answer second-0',
		topic: 'Second topic',
		skill: 'Second skill title',
		dot: expected.dot,
		tint: expected.tint,
		ink: expected.ink
	});
	assert.notEqual(question.dot, topicColour(0).dot);
});

test('quizQuestions returns empty for an empty selection, no taught skills or an empty bank', () => {
	const bank: Bank = { skills: [makeSkill('s1', 'Topic A', 2)] };
	assert.deepEqual(quizQuestions(bank, taught('s1'), []), []);
	assert.deepEqual(quizQuestions(bank, taught(), ['Topic A']), []);
	assert.deepEqual(quizQuestions({ skills: [] }, taught('s1'), ['Topic A']), []);
	const noQuestions: Bank = { skills: [makeSkill('empty', 'Topic A', 0)] };
	assert.deepEqual(quizQuestions(noQuestions, taught('empty'), ['Topic A']), []);
});

test('quizOrder never repeats a question and returns every input exactly once', () => {
	const bank: Bank = {
		skills: [makeSkill('a', 'T', 1), makeSkill('b', 'T', 3), makeSkill('c', 'T', 5)]
	};
	const questions = quizQuestions(bank, taught('a', 'b', 'c'), ['T']);
	const inputIds = ids(questions);
	for (let seed = 1; seed <= 30; seed++) {
		const ordered = quizOrder(questions, seeded(seed));
		assert.equal(ordered.length, questions.length);
		assert.equal(new Set(ordered.map((q) => q.id)).size, questions.length);
		assert.deepEqual(ids(ordered).sort(), [...inputIds].sort());
	}
});

test('quizOrder covers every skill with questions left once per round, through uneven counts', () => {
	const bank: Bank = {
		skills: [makeSkill('a', 'T', 1), makeSkill('b', 'T', 3), makeSkill('c', 'T', 5)]
	};
	const questions = quizQuestions(bank, taught('a', 'b', 'c'), ['T']);
	const counts = { a: 1, b: 3, c: 5 };
	for (let seed = 1; seed <= 40; seed++) {
		assertRounds(quizOrder(questions, seeded(seed)), counts);
	}
});

test('quizOrder covers each skill once before repeating even when counts are equal', () => {
	const bank: Bank = {
		skills: [makeSkill('a', 'T', 4), makeSkill('b', 'T', 4), makeSkill('c', 'T', 4)]
	};
	const questions = quizQuestions(bank, taught('a', 'b', 'c'), ['T']);
	const ordered = quizOrder(questions, seeded(5));
	assertRounds(ordered, { a: 4, b: 4, c: 4 });
	// First round: every skill once.
	assert.equal(new Set(ordered.slice(0, 3).map((q) => q.skillId)).size, 3);
});

test('quizOrder handles a single skill and an empty list without errors', () => {
	const questions = quizQuestions({ skills: [makeSkill('only', 'T', 4)] }, taught('only'), ['T']);
	const ordered = quizOrder(questions, seeded(2));
	assert.equal(ordered.length, 4);
	assert.equal(new Set(ids(ordered)).size, 4);
	assert.ok(ordered.every((q) => q.skillId === 'only'));
	assertRounds(ordered, { only: 4 });
	assert.deepEqual(quizOrder([]), []);
});

test('quizOrder is deterministic with a seeded rng and varies across seeds', () => {
	const bank: Bank = {
		skills: [makeSkill('a', 'T', 2), makeSkill('b', 'T', 3), makeSkill('c', 'T', 3)]
	};
	const questions = quizQuestions(bank, taught('a', 'b', 'c'), ['T']);
	assert.deepEqual(ids(quizOrder(questions, seeded(7))), ids(quizOrder(questions, seeded(7))));
	const orders = new Set<string>();
	for (let seed = 1; seed <= 10; seed++)
		orders.add(ids(quizOrder(questions, seeded(seed))).join(','));
	assert.ok(orders.size > 1);
});

test('reshuffling starts afresh with the full set in a new order', () => {
	const bank: Bank = {
		skills: [makeSkill('a', 'T', 3), makeSkill('b', 'T', 3)]
	};
	const questions = quizQuestions(bank, taught('a', 'b'), ['T']);
	// First playthrough: reaching the end of the array means every question is used.
	const first = quizOrder(questions, seeded(1));
	assert.equal(first.length, 6);
	assert.equal(new Set(ids(first)).size, 6);
	// Reshuffle from the same questions gives every question again, not just unused ones.
	const second = quizOrder(questions, seeded(2));
	assert.equal(second.length, 6);
	assert.equal(new Set(ids(second)).size, 6);
	assert.deepEqual(ids(second).sort(), ids(questions).sort());
	assert.notDeepEqual(ids(second), ids(first));
	// A reshuffle is a fresh shuffle, independent of any earlier order.
	assert.deepEqual(ids(quizOrder(questions, seeded(1))), ids(first));
});

test('quizOrder does not mutate the input array or its question objects', () => {
	const bank: Bank = {
		skills: [makeSkill('a', 'T', 2), makeSkill('b', 'T', 3)]
	};
	const questions = quizQuestions(bank, taught('a', 'b'), ['T']);
	const arrayBefore = [...questions];
	const objectsBefore = structuredClone(questions);
	const ordered = quizOrder(questions, seeded(9));
	assert.deepEqual(questions, arrayBefore);
	assert.deepEqual(questions, objectsBefore);
	assert.notEqual(ordered, questions);
	// Returned items are the same question objects, not copies.
	for (const question of ordered) assert.ok(questions.includes(question));
});
