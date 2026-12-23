import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actions, load } from '../../routes/c/[code]/+page.server.ts';
import { load as quiz } from '../../routes/c/[code]/quiz/+page.server.ts';
import type { ClassDoc } from '../types.ts';
import { getBank, getStore, newDoc } from './app.ts';

process.env.DB_PATH = ':memory:';

const COURSE = 'aqa-gcse-physics';
const CODE = 'WXYZ2345';
const [first, second] = getBank(COURSE).skills;
assert.ok(first && second && first.topic === second.topic, 'need two skills in one topic');

/** Saved in the format that predates unticked history. */
const saved: ClassDoc = {
	...newDoc(COURSE),
	state: {
		lesson: 4,
		skills: {
			[first.id]: { taughtAt: 1, practices: 2, lastPracticed: 3 },
			[second.id]: { taughtAt: 2, practices: 1, lastPracticed: 4 }
		},
		lastUsed: {}
	}
};
assert.ok(getStore().create(CODE, saved), 'test class could not be created');

function post(fields: Record<string, string>) {
	const body = new URLSearchParams(fields);
	return { params: { code: CODE }, request: new Request('http://x', { method: 'POST', body }) };
}
const tick = (skill: string, taught: '0' | '1') => actions.toggle(post({ skill, taught }));
const taughtIds = () =>
	load({ params: { code: CODE } })
		.skills.filter((s) => s.taught)
		.map((s) => s.id);
const quizSkills = () => {
	const url = new URL(`http://x/c/${CODE}/quiz`);
	url.searchParams.set('topic', first.topic);
	return new Set(quiz({ params: { code: CODE }, url }).questions.map((q) => q.skillId));
};

test('a class saved in the existing format loads unchanged', () => {
	assert.deepEqual(getStore().get(CODE), saved);
	assert.deepEqual(taughtIds(), [first.id, second.id]);
});

test('unticking is saved, hides the skill and can be undone', async () => {
	await tick(first.id, '0');
	assert.deepEqual(taughtIds(), [second.id]);
	assert.deepEqual(quizSkills(), new Set([second.id]));
	assert.deepEqual(getStore().get(CODE)?.state.unticked, {
		[first.id]: saved.state.skills[first.id]
	});
	await tick(first.id, '1');
	assert.deepEqual(getStore().get(CODE), saved);
});

test('generating a Do Now permanently discards unticked history', async () => {
	await tick(first.id, '0');
	await actions.generate(post({ title: '' }));
	const doc = getStore().get(CODE);
	assert.equal(doc?.state.unticked, undefined);
	assert.deepEqual(
		doc?.doNow?.items.map((i) => i.skillId),
		[second.id]
	);
	await tick(first.id, '1');
	assert.deepEqual(getStore().get(CODE)?.state.skills[first.id], {
		taughtAt: 5,
		practices: 0,
		lastPracticed: 5
	});
});
