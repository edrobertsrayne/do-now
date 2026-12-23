import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actions, load } from '../../routes/c/[code]/+page.server.ts';
import type { ClassState, Skill } from '../types.ts';
import { getBank, getStore, newDoc } from './app.ts';

process.env.DB_PATH = ':memory:';

const COURSE = 'aqa-gcse-physics';
const bank = getBank(COURSE);
const [first] = bank.skills;
assert.ok(first);
const topic = first.topic;
const inTopic = bank.skills.filter((s) => s.topic === topic);
const [a1, a2] = inTopic;
const other = bank.skills.find((s) => s.topic !== topic);
assert.ok(a1 && a2 && other && inTopic.length > 2, 'the test bank is too small');

/** A class with some skills of the topic taught and practised, plus one from another topic. */
const partlyTaught: ClassState = {
	lesson: 9,
	skills: {
		[a1.id]: { taughtAt: 2, practices: 3, lastPracticed: 8 },
		[a2.id]: { taughtAt: 5, practices: 1, lastPracticed: 6 },
		[other.id]: { taughtAt: 6, practices: 2, lastPracticed: 8 }
	},
	lastUsed: { [a1.questions[0]?.id ?? '']: 8 }
};

let classes = 0;
function makeClass(state: ClassState): string {
	const code = `WXYZ23${'ABCDEFGH'[classes++]}2`;
	assert.ok(getStore().create(code, { ...newDoc(COURSE), state }));
	return code;
}

function post(
	action: keyof typeof actions,
	code: string,
	fields: Record<string, string> = { topic }
) {
	const body = new FormData();
	for (const [name, value] of Object.entries(fields)) body.append(name, value);
	const request = new Request(`http://localhost/c/${code}`, { method: 'POST', body });
	return actions[action]({ params: { code }, request });
}

const stateOf = (code: string) => getStore().get(code)?.state;
const taughtIds = (code: string) =>
	load({ params: { code } })
		.skills.filter((s) => s.taught)
		.map((s) => s.id);
const ids = (skills: Skill[]) => skills.map((s) => s.id);

test('tickAll from none taught ticks exactly the skills in the topic', async () => {
	const code = makeClass({ lesson: 4, skills: {}, lastUsed: {} });
	await post('tickAll', code);
	assert.deepEqual(taughtIds(code), ids(inTopic));
	for (const s of inTopic)
		assert.deepEqual(stateOf(code)?.skills[s.id], {
			taughtAt: 4,
			practices: 0,
			lastPracticed: 4
		});
});

test('tickAll leaves already-taught and other-topic schedules untouched', async () => {
	const code = makeClass(partlyTaught);
	await post('tickAll', code);
	const state = stateOf(code);
	for (const [id, schedule] of Object.entries(partlyTaught.skills))
		assert.deepEqual(state?.skills[id], schedule);
	assert.deepEqual(new Set(Object.keys(state?.skills ?? {})), new Set([...ids(inTopic), other.id]));
	assert.deepEqual(state?.lastUsed, partlyTaught.lastUsed);
});

test('untickAll matches unticking each taught skill individually', async () => {
	const bulk = makeClass(partlyTaught);
	const single = makeClass(partlyTaught);
	await post('untickAll', bulk);
	for (const skill of [a1, a2]) await post('toggle', single, { skill: skill.id, taught: '0' });
	assert.deepEqual(stateOf(bulk), stateOf(single));
	assert.deepEqual(stateOf(bulk)?.skills[other.id], partlyTaught.skills[other.id]);
});

test('an unknown or missing topic is a 400 and changes nothing', async () => {
	const code = makeClass(partlyTaught);
	for (const action of ['tickAll', 'untickAll'] as const) {
		for (const fields of [{ topic: 'No such topic' }, { topic: '' }]) {
			const result = await post(action, code, fields);
			assert.equal(result?.status, 400);
		}
	}
	assert.deepEqual(stateOf(code), partlyTaught);
});
