import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markTaught, newClass } from './scheduler.ts';
import { buildQuizDeck, nextQuizStep, prevQuizStep, quizSkills, quizStep } from './quiz.ts';
import type { Bank, Question, Skill } from './types.ts';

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

function makeSkill(id: string, topic: string, n: number): Skill {
	return {
		id,
		title: `Skill ${id}`,
		topic,
		specRefs: ['4.1'],
		questions: Array.from({ length: n }, (_, j) => ({
			id: `${id}-q${j}`,
			command: 'State',
			prompt: `Prompt ${id}-${j}`,
			answer: `Answer ${id}-${j}`,
			status: 'draft' as const
		}))
	};
}

test('same seeded rng gives the same deck order', () => {
	const skills = [makeSkill('a', 'T', 3), makeSkill('b', 'T', 2), makeSkill('c', 'T', 4)];
	const order = (seed: number) => buildQuizDeck(skills, seeded(seed)).map((it) => it.question.id);
	assert.deepEqual(order(7), order(7));
	assert.deepEqual(order(11), order(11));
});

test('a stubbed rng gives a predictable deck order', () => {
	const skills = [makeSkill('a', 'T', 2), makeSkill('b', 'T', 1)];
	// rng always 0: Fisher-Yates picks index 0 each time, reversing shorter lists.
	// Skill order [a, b] -> [b, a]; each skill's questions are shuffled too.
	const deck = buildQuizDeck(skills, () => 0);
	assert.deepEqual(
		deck.map((it) => it.question.id),
		['b-q0', 'a-q1', 'a-q0']
	);
});

test('every skill with questions appears once per round before any skill repeats', () => {
	const skills = [
		makeSkill('a', 'T', 4),
		makeSkill('b', 'T', 4),
		makeSkill('c', 'T', 4),
		makeSkill('d', 'T', 4)
	];
	for (let seed = 1; seed <= 30; seed++) {
		const deck = buildQuizDeck(skills, seeded(seed));
		assert.equal(deck.length, 16);
		for (let round = 0; round < 4; round++) {
			const roundSkills = deck.slice(round * 4, round * 4 + 4).map((it) => it.skillId);
			assert.equal(new Set(roundSkills).size, 4, `round ${round} should contain every skill once`);
		}
	}
});

test('no question repeats and the deck uses every question exactly once', () => {
	const skills = [makeSkill('a', 'T', 5), makeSkill('b', 'T', 2), makeSkill('c', 'T', 1)];
	const deck = buildQuizDeck(skills, seeded(3));
	const ids = deck.map((it) => it.question.id);
	assert.equal(ids.length, 8);
	assert.equal(new Set(ids).size, 8);
	const expected = skills.flatMap((s) => s.questions.map((q) => q.id));
	assert.deepEqual([...ids].sort(), expected.sort());
});

test('uneven question counts: skills drop out of later rounds once used up', () => {
	const skills = [makeSkill('a', 'T', 5), makeSkill('b', 'T', 1), makeSkill('c', 'T', 2)];
	for (let seed = 1; seed <= 20; seed++) {
		const deck = buildQuizDeck(skills, seeded(seed));
		assert.equal(deck.length, 8);
		const counts = { a: 0, b: 0, c: 0 } as Record<string, number>;
		for (const it of deck) counts[it.skillId] = (counts[it.skillId] ?? 0) + 1;
		assert.deepEqual(counts, { a: 5, b: 1, c: 2 });
		// Round 1 has all three skills once.
		assert.deepEqual([...new Set(deck.slice(0, 3).map((it) => it.skillId))].sort(), [
			'a',
			'b',
			'c'
		]);
		// Round 2 has a and c only; b is finished after round 1.
		assert.deepEqual([...new Set(deck.slice(3, 5).map((it) => it.skillId))].sort(), ['a', 'c']);
		// Round 3 onwards only a remains.
		assert.ok(deck.slice(5).every((it) => it.skillId === 'a'));
	}
});

test('skills with no questions are skipped, and all-empty input yields an empty deck', () => {
	const empty = [makeSkill('empty1', 'T', 0), makeSkill('empty2', 'T', 0)];
	assert.deepEqual(buildQuizDeck(empty, seeded(1)), []);

	const mixed = [makeSkill('a', 'T', 2), makeSkill('empty', 'T', 0), makeSkill('b', 'T', 1)];
	const deck = buildQuizDeck(mixed, seeded(2));
	assert.deepEqual([...new Set(deck.map((it) => it.skillId))].sort(), ['a', 'b']);
	assert.equal(deck.length, 3);
});

test('empty input yields an empty deck', () => {
	assert.deepEqual(buildQuizDeck([], seeded(1)), []);
	assert.deepEqual(
		buildQuizDeck([], () => 0.5),
		[]
	);
});

test('draft questions are included', () => {
	const skill = makeSkill('a', 'T', 1);
	const deck = buildQuizDeck([skill], seeded(4));
	assert.equal(deck.length, 1);
	assert.equal(deck[0]?.question.status, 'draft');
});

test('quizSkills picks taught skills in the chosen topics only', () => {
	const bank: Bank = {
		skills: [makeSkill('a', 'Energy', 2), makeSkill('b', 'Forces', 2), makeSkill('c', 'Energy', 0)]
	};
	let state = newClass();
	state = markTaught(bank, state, 'a');
	state = markTaught(bank, state, 'b');
	state = markTaught(bank, state, 'c');
	const picked = quizSkills(bank, state, ['Energy']);
	assert.deepEqual(
		picked.map((s) => s.id),
		['a', 'c']
	);
	assert.deepEqual(quizSkills(bank, state, ['Waves']), []);
	assert.deepEqual(quizSkills(bank, newClass(), ['Energy']), []);
	// A taught zero-question skill is picked by topic but contributes no deck items.
	assert.equal(buildQuizDeck(picked, seeded(5)).length, 2);
});

test('quiz step model reveals the answer, advances, goes back and reports exhaustion', () => {
	const count = 2;
	assert.deepEqual(quizStep(0, count), { index: 0, revealed: false, exhausted: false });
	assert.deepEqual(quizStep(1, count), { index: 0, revealed: true, exhausted: false });
	assert.deepEqual(quizStep(2, count), { index: 1, revealed: false, exhausted: false });
	assert.deepEqual(quizStep(3, count), { index: 1, revealed: true, exhausted: false });
	assert.deepEqual(quizStep(4, count), { index: 2, revealed: false, exhausted: true });

	assert.equal(nextQuizStep(0, count), 1);
	assert.equal(nextQuizStep(3, count), 4);
	// Exhausted is terminal: advancing stays exhausted.
	assert.equal(nextQuizStep(4, count), 4);
	assert.equal(prevQuizStep(4), 3);
	assert.equal(prevQuizStep(1), 0);
	assert.equal(prevQuizStep(0), 0);
	// No questions at all is immediately exhausted.
	assert.deepEqual(quizStep(0, 0), { index: 0, revealed: false, exhausted: true });
});

test('Question type is unchanged: deck items expose the bank question', () => {
	const skill = makeSkill('a', 'T', 1);
	const deck = buildQuizDeck([skill], seeded(9));
	const question: Question | undefined = deck[0]?.question;
	assert.ok(question);
	const first = deck[0];
	assert.ok(first);
	assert.equal(first.topic, 'T');
	assert.equal(first.skill, 'Skill a');
	assert.equal(first.skillId, 'a');
});
