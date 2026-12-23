import assert from 'node:assert/strict';
import { test } from 'node:test';
import { START, advance, back, isDone, isRevealed, quizKey, type QuizFlow } from './quizFlow.ts';

/** Apply a sequence of steps to a quiz with `count` questions. */
function run(count: number, steps: Array<'next' | 'back'>): QuizFlow {
	let flow = START;
	for (const step of steps) {
		flow = step === 'next' ? advance(flow, count) : back(flow);
	}
	return flow;
}

test('start is hidden on the first question', () => {
	assert.deepEqual(START, { pos: 0, shown: 0 });
	assert.equal(isRevealed(START), false);
	assert.equal(isDone(START, 3), false);
	assert.equal(isDone(START, 1), false);
	assert.equal(isDone(START, 0), true);
});

test('advance reveals the answer first, then moves to the next hidden question', () => {
	const revealed = advance(START, 3);
	assert.deepEqual(revealed, { pos: 0, shown: 1 });
	assert.equal(isRevealed(revealed), true);
	assert.equal(isDone(revealed, 3), false);

	const moved = advance(revealed, 3);
	assert.deepEqual(moved, { pos: 1, shown: 1 });
	assert.equal(isRevealed(moved), false);
	assert.equal(isDone(moved, 3), false);
});

test('every question is revealed and then advances to the end', () => {
	assert.deepEqual(run(3, ['next']), { pos: 0, shown: 1 });
	assert.deepEqual(run(3, ['next', 'next']), { pos: 1, shown: 1 });
	assert.deepEqual(run(3, ['next', 'next', 'next']), { pos: 1, shown: 2 });
	assert.deepEqual(run(3, ['next', 'next', 'next', 'next']), { pos: 2, shown: 2 });
	assert.deepEqual(run(3, ['next', 'next', 'next', 'next', 'next']), { pos: 2, shown: 3 });
	const done = run(3, ['next', 'next', 'next', 'next', 'next', 'next']);
	assert.deepEqual(done, { pos: 3, shown: 3 });
	assert.equal(isDone(done, 3), true);
	assert.equal(isRevealed(done), false);
	assert.equal(advance(done, 3), done, 'advance on the end screen changes nothing');
});

test('a single question behaves like any other and ends after its answer', () => {
	assert.deepEqual(run(1, ['next']), { pos: 0, shown: 1 });
	assert.equal(isDone(run(1, ['next']), 1), false);
	const done = run(1, ['next', 'next']);
	assert.deepEqual(done, { pos: 1, shown: 1 });
	assert.equal(isDone(done, 1), true);
	assert.equal(advance(done, 1), done);
});

test('back never goes below the first question and keeps shown unchanged', () => {
	assert.deepEqual(back(START), START);
	assert.deepEqual(back({ pos: 0, shown: 3 }), { pos: 0, shown: 3 });
	assert.deepEqual(back({ pos: 2, shown: 2 }), { pos: 1, shown: 2 });
	assert.deepEqual(back({ pos: 1, shown: 1 }), { pos: 0, shown: 1 });
});

test('earlier questions reopen with the answer showing and going forward returns to the frontier hidden', () => {
	let flow = START;
	flow = advance(flow, 3); // reveal q1
	flow = advance(flow, 3); // q2 hidden
	flow = advance(flow, 3); // reveal q2
	assert.deepEqual(flow, { pos: 1, shown: 2 });
	flow = back(flow);
	assert.deepEqual(flow, { pos: 0, shown: 2 });
	assert.equal(isRevealed(flow), true, 'earlier question shows its answer');

	flow = advance(flow, 3);
	assert.deepEqual(flow, { pos: 1, shown: 2 });
	assert.equal(isRevealed(flow), true, 'q2 was already revealed');

	flow = advance(flow, 3);
	assert.deepEqual(flow, { pos: 2, shown: 2 });
	assert.equal(isRevealed(flow), false, 'q3 is still hidden');

	flow = back(flow);
	flow = back(flow);
	assert.deepEqual(flow, { pos: 0, shown: 2 });
	flow = advance(flow, 3);
	flow = advance(flow, 3);
	assert.deepEqual(flow, { pos: 2, shown: 2 });
	assert.equal(isRevealed(flow), false, 'returning to the furthest question does not reveal it');
	flow = advance(flow, 3);
	assert.deepEqual(flow, { pos: 2, shown: 3 });
	assert.equal(isRevealed(flow), true, 'arriving is not revealing; the next press reveals');
});

test('going back from the end screen reopens the last question', () => {
	const done = run(2, ['next', 'next', 'next', 'next']);
	assert.deepEqual(done, { pos: 2, shown: 2 });
	assert.equal(isDone(done, 2), true);
	const last = back(done);
	assert.deepEqual(last, { pos: 1, shown: 2 });
	assert.equal(isDone(last, 2), false);
	assert.equal(isRevealed(last), true);
	assert.deepEqual(advance(last, 2), done);
});

test('the end is only reached once every answer has been revealed', () => {
	for (let steps = 0; steps <= 6; steps++) {
		const done = run(2, Array<'next'>(steps).fill('next'));
		if (isDone(done, 2)) assert.deepEqual(done, { pos: 2, shown: 2 });
	}
	const done = run(2, ['next', 'next', 'next', 'next']);
	assert.deepEqual(done, { pos: 2, shown: 2 });
	const last = back(done);
	assert.deepEqual(last, { pos: 1, shown: 2 });
	assert.equal(isRevealed(last), true);
});

test('START is a fresh state suitable for a reshuffle', () => {
	assert.deepEqual(START, { pos: 0, shown: 0 });
	const afterReshuffle = advance(START, 2);
	assert.deepEqual(afterReshuffle, { pos: 0, shown: 1 });
	assert.deepEqual(START, { pos: 0, shown: 0 }, 'START was not mutated');
});

test('quizKey maps the quiz shortcuts and ignores everything else', () => {
	for (const key of [' ', 'ArrowRight', 'PageDown']) assert.equal(quizKey(key), 'next', key);
	for (const key of ['ArrowLeft', 'Backspace', 'PageUp']) assert.equal(quizKey(key), 'back', key);
	for (const key of ['f', 'F']) assert.equal(quizKey(key), 'fullscreen', key);
	for (const key of ['', 'Enter', 'Tab', 'a', 'A', 'Escape', 'Space', '0']) {
		assert.equal(quizKey(key), null, key);
	}
});
