import assert from 'node:assert/strict';
import { test } from 'node:test';
import { muteQuestion, unmuteQuestion, withoutMuted } from './mute.ts';
import { drop } from './quizFlow.ts';
import { generateDoNow, markTaught, newClass } from './scheduler.ts';
import { passwordMatches } from './server/reviewAuth.ts';
import { createStore } from './server/store.ts';
import type { Bank, ClassDoc } from './types.ts';

const bank: Bank = {
	skills: [
		{
			id: 's',
			title: 'S',
			topic: 'T',
			specRefs: [],
			questions: ['a', 'b'].map((id) => ({
				id,
				command: 'State',
				prompt: id,
				answer: id,
				status: 'draft' as const
			}))
		}
	]
};

function generated(): ClassDoc {
	const { state, doNow } = generateDoNow(bank, markTaught(bank, newClass(), 's'));
	return { course: 'c', size: 5, state, doNow };
}

test('muting a question in the Do Now swaps in another and hides it from later ones', () => {
	const doc = muteQuestion(bank, generated(), 'a');
	assert.deepEqual(
		doc.doNow?.items.map((it) => it.question.id),
		['b']
	);
	assert.equal(doc.state.skills.s?.practices, 1);
	const next = generateDoNow(withoutMuted(bank, doc.muted), doc.state);
	assert.deepEqual(
		next.doNow.items.map((it) => it.question.id),
		['b']
	);
});

test('with nothing to swap in the item is dropped and its practice rolled back', () => {
	const doc = muteQuestion(bank, muteQuestion(bank, generated(), 'a'), 'b');
	assert.deepEqual(doc.doNow?.items, []);
	assert.equal(doc.state.skills.s?.practices, 0);
	assert.deepEqual(doc.state.lastUsed, {});
	assert.deepEqual(unmuteQuestion(doc, 'a').muted, ['b']);
});

test('flags count each class once and can be withdrawn or reviewed', () => {
	const store = createStore(':memory:');
	const flag = { course: 'c', questionId: 'a', classCode: 'ONE' };
	store.flag(flag);
	store.flag(flag);
	store.flag({ ...flag, classCode: 'TWO' });
	assert.equal(store.flagged()[0]?.classes, 2);
	store.unflag(flag);
	assert.equal(store.flagged()[0]?.classes, 1);
	store.clearFlags('c', 'a');
	assert.deepEqual(store.flagged(), []);
});

test('review password comes from a Basic header', () => {
	const header = (s: string) => `Basic ${Buffer.from(s).toString('base64')}`;
	assert.ok(passwordMatches(header('ed:pa:ss'), 'pa:ss'));
	assert.ok(!passwordMatches(header('ed:nope'), 'pa:ss'));
	assert.ok(!passwordMatches(null, 'pa:ss'));
});

test('dropping a quiz question keeps the position and reveal state consistent', () => {
	assert.deepEqual(drop({ pos: 2, shown: 3 }, 2), { pos: 2, shown: 2 });
	assert.deepEqual(drop({ pos: 2, shown: 2 }, 2), { pos: 2, shown: 2 });
	assert.deepEqual(drop({ pos: 2, shown: 3 }, 0), { pos: 1, shown: 2 });
});
