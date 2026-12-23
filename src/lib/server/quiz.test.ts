import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { load } from '../../routes/c/[code]/quiz/+page.server.ts';
import type { Bank, ClassDoc, ClassState, Skill } from '../types.ts';
import { getBank, getStore, newDoc } from './app.ts';

process.env.DB_PATH = ':memory:';

const COURSE = 'aqa-gcse-physics';
const CODE = 'WXYZ2345';
const bank: Bank = getBank(COURSE);

const byTopic = new Map<string, Skill[]>();
for (const skill of bank.skills) {
	const list = byTopic.get(skill.topic);
	if (list) list.push(skill);
	else byTopic.set(skill.topic, [skill]);
}
const entries = [...byTopic.entries()].filter(([, skills]) => skills.length > 0);
const topicAEntry = entries.find(([, skills]) => skills.length >= 3);
const otherTopics = entries.filter(([topic]) => topic !== topicAEntry?.[0]);
assert.ok(topicAEntry, 'the bank needs a topic with at least three skills');
assert.ok(otherTopics.length >= 2, 'the bank needs at least three topics');
const [topicA, skillsA] = topicAEntry;
const [topicB, skillsB] = otherTopics[0] as [string, Skill[]];
const [topicC] = otherTopics[1] as [string, Skill[]];

const [skillA1, skillA2, skillA3] = skillsA;
const [skillB1] = skillsB;
assert.ok(skillA1 && skillA2 && skillA3 && skillB1, 'the test bank is too small');
const sampleQuestion = skillA1.questions[0];
assert.ok(sampleQuestion, 'the test skill needs a question');

const baseState: ClassState = {
	lesson: 9,
	skills: {
		[skillA1.id]: { taughtAt: 2, practices: 1, lastPracticed: 8 },
		[skillA2.id]: { taughtAt: 5, practices: 0, lastPracticed: 5 },
		[skillB1.id]: { taughtAt: 6, practices: 2, lastPracticed: 8 }
	},
	lastUsed: { [sampleQuestion.id]: 8 }
};
const baseDoc: ClassDoc = {
	...newDoc(COURSE),
	state: baseState,
	doNow: { lesson: 9, title: 'Recap', items: [] }
};

const store = getStore();
assert.ok(store.create(CODE, baseDoc), 'test class could not be created');

function get(code: string, topics: string[] = []) {
	const url = new URL(`http://localhost/c/${code}/quiz`);
	for (const topic of topics) url.searchParams.append('topic', topic);
	return load({ params: { code }, url });
}

function questionIds(...skills: Skill[]): string[] {
	return skills.flatMap((skills) => skills.questions.map((q) => q.id)).sort();
}

function returnedIds(result: ReturnType<typeof get>): string[] {
	return result.questions.map((q) => q.id).sort();
}

test('load returns only taught questions in the chosen topic, shuffled through quizOrder', () => {
	const result = get(CODE, [topicA]);
	assert.equal(result.code, CODE);
	// Draft and reviewed questions alike, from taught skills only.
	assert.deepEqual(returnedIds(result), questionIds(skillA1, skillA2));
	const returned = new Set(result.questions.map((q) => q.id));
	for (const question of [...skillA1.questions, ...skillA2.questions]) {
		assert.ok(returned.has(question.id), `missing ${question.id}`);
	}
	assert.ok(result.questions.some((q) => q.skillId === skillA1.id));
	assert.ok(result.questions.some((q) => q.skillId === skillA2.id));
	assert.ok(!result.questions.some((q) => q.skillId === skillA3.id), 'untaught skill leaked');
	assert.ok(!result.questions.some((q) => q.skillId === skillB1.id), 'other topic leaked');
	assert.ok(result.questions.every((q) => q.topic === topicA));
	// quizOrder's first round covers every taught skill in the topic once before repeating.
	const firstRound = result.questions.slice(0, 2);
	assert.deepEqual(new Set(firstRound.map((q) => q.skillId)), new Set([skillA1.id, skillA2.id]));
	const draftIds = new Set(
		[...skillA1.questions, ...skillA2.questions]
			.filter((q) => q.status === 'draft')
			.map((q) => q.id)
	);
	for (const id of draftIds) assert.ok(returned.has(id), `draft ${id} was filtered out`);
});

test('load combines several topics and ignores repeated or duplicate topic parameters', () => {
	const combined = questionIds(skillA1, skillA2, skillB1);
	assert.deepEqual(returnedIds(get(CODE, [topicA, topicB])), combined);
	const once = returnedIds(get(CODE, [topicA]));
	const twice = returnedIds(get(CODE, [topicA, topicA]));
	assert.deepEqual(twice, once);
	assert.equal(twice.length, once.length);
	const repeated = returnedIds(get(CODE, [topicA, topicB, topicA]));
	assert.deepEqual(repeated, combined);
	assert.equal(repeated.length, combined.length);
});

test('load ignores missing, blank, unknown and untaught topics but keeps valid ones', () => {
	assert.deepEqual(returnedIds(get(CODE)), []);
	assert.deepEqual(returnedIds(get(CODE, [''])), []);
	assert.deepEqual(returnedIds(get(CODE, ['No such topic'])), []);
	assert.deepEqual(returnedIds(get(CODE, [topicC])), []);
	const mixed = returnedIds(get(CODE, [topicA, '', 'No such topic', topicC]));
	assert.deepEqual(mixed, questionIds(skillA1, skillA2));
});

test('load throws 404 for an unknown or malformed class code', () => {
	for (const code of ['ZZZZ2345', 'bad']) {
		assert.throws(
			() => get(code, [topicA]),
			(err: unknown) => (err as { status?: number }).status === 404
		);
	}
});

test('load performs no writes and leaves the schedule, lesson and Do Now untouched', () => {
	const saveMock = mock.method(store, 'save');
	const createMock = mock.method(store, 'create');
	try {
		const before = structuredClone(store.get(CODE));
		assert.deepEqual(before, baseDoc);

		get(CODE, [topicA]);
		get(CODE, [topicA, topicB]);
		get(CODE);
		get(CODE, ['No such topic']);
		assert.throws(() => get('ZZZZ2345', [topicA]));

		assert.equal(saveMock.mock.callCount(), 0);
		assert.equal(createMock.mock.callCount(), 0);
		const after = store.get(CODE);
		assert.deepEqual(after, before);
		assert.ok(after);
		assert.equal(after.state.lesson, baseState.lesson);
		assert.deepEqual(after.state.skills, baseState.skills);
		assert.deepEqual(after.state.lastUsed, baseState.lastUsed);
		assert.deepEqual(after.doNow, baseDoc.doNow);
	} finally {
		saveMock.mock.restore();
		createMock.mock.restore();
	}
});
