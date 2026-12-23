import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import type { Component } from 'svelte';
import { createServer } from 'vite';

const vite = await createServer({
	// Each SSR test file needs its own cache: parallel test processes invalidate a shared one.
	cacheDir: 'node_modules/.vite/test-quiz-card',
	server: { middlewareMode: true, hmr: false, ws: false },
	appType: 'custom',
	logLevel: 'error'
});
after(() => vite.close());

// Render through Vite too, or two Svelte copies load and rendering throws.
const { render } = (await vite.ssrLoadModule('svelte/server')) as typeof import('svelte/server');

type Topic = { name: string; dot: string };
type Skill = { topic: string; taught: boolean; questions: number };
type Props = { code: string; topics: Topic[]; skills: Skill[]; off?: string[] };

const QuizCard = (await vite.ssrLoadModule('/src/lib/QuizCard.svelte')).default as Component<Props>;

const topics: Topic[] = [
	{ name: 'Forces', dot: '#111' },
	{ name: 'Motion, energy & momentum', dot: '#222' },
	{ name: 'Waves', dot: '#333' },
	{ name: 'Electricity', dot: '#444' }
];
const skills: Skill[] = [
	{ topic: 'Forces', taught: true, questions: 3 },
	{ topic: 'Motion, energy & momentum', taught: true, questions: 2 },
	{ topic: 'Waves', taught: false, questions: 4 },
	{ topic: 'Electricity', taught: true, questions: 0 }
];

function renderCard(off: string[] = []) {
	return render(QuizCard, { props: { code: 'ABC123', topics, skills, off } }).body;
}

function inputs(body: string) {
	return [...body.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
}

// Attribute values in SSR markup are HTML-escaped; the browser decodes them before submitting.
function decode(text: string) {
	return text
		.replaceAll('&amp;', '&')
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&#39;', "'");
}

function inputValue(tag: string, attr: string) {
	const match = new RegExp(`\\b${attr}="([^"]*)"`).exec(tag);
	return match ? decode(match[1] ?? '') : null;
}

function checkedTopics(body: string) {
	return inputs(body)
		.filter((tag) => /\bchecked\b/.test(tag))
		.map((tag) => inputValue(tag, 'value'));
}

function startTag(body: string) {
	return /<button\b[^>]*>Start<\/button>/.exec(body)?.[0] ?? '';
}

function quizUrl(body: string) {
	const match = /<form\b[^>]*\baction="([^"]*)"/.exec(body);
	assert.ok(match);
	assert.equal(match[1], '/c/ABC123/quiz');
	const params = new URLSearchParams();
	for (const tag of inputs(body).filter((t) => /\bchecked\b/.test(t))) {
		params.append(inputValue(tag, 'name') ?? '', inputValue(tag, 'value') ?? '');
	}
	return new URL(`${match[1]}?${params.toString()}`, 'http://localhost');
}

test('lists only topics that have a taught skill with questions, in topic order', () => {
	const body = renderCard();
	const labels = [...body.matchAll(/<span class="name[^"]*">([^<]*)<\/span>/g)].map((m) =>
		decode(m[1] ?? '')
	);
	assert.deepEqual(labels, ['Forces', 'Motion, energy & momentum']);
	assert.ok(!body.includes('Waves'));
	assert.ok(!body.includes('Electricity'));
	assert.equal(inputs(body).length, 2);
});

test('every listed topic is on by default', () => {
	const body = renderCard();
	assert.deepEqual(checkedTopics(body), ['Forces', 'Motion, energy & momentum']);
	assert.ok(!/\bdisabled\b/.test(startTag(body)));
});

test('Start is disabled when all topics are off, and enabled when some are on', () => {
	const none = renderCard(['Forces', 'Motion, energy & momentum']);
	assert.deepEqual(checkedTopics(none), []);
	assert.match(startTag(none), /\bdisabled\b/);

	const some = renderCard(['Forces']);
	assert.deepEqual(checkedTopics(some), ['Motion, energy & momentum']);
	assert.ok(!/\bdisabled\b/.test(startTag(some)));
});

test('no taught skills shows the empty state and a disabled Start', () => {
	const noTaught = render(QuizCard, {
		props: { code: 'ABC123', topics, skills: skills.map((s) => ({ ...s, taught: false })), off: [] }
	}).body;
	assert.match(noTaught, /Tick at least one skill you have taught to start a quiz\./);
	assert.equal(inputs(noTaught).length, 0);
	assert.match(startTag(noTaught), /\bdisabled\b/);
});

test('form points at the quiz route and encodes the full selection as repeated topic params', () => {
	const body = renderCard();
	assert.match(body, /<form\b[^>]*\bmethod="GET"/i);
	const url = quizUrl(body);
	assert.equal(url.pathname, '/c/ABC123/quiz');
	assert.deepEqual(url.searchParams.getAll('topic'), ['Forces', 'Motion, energy & momentum']);
	assert.ok(url.search.includes('topic=Forces'));
});

test('a partial selection with commas and ampersands round-trips through the URL', () => {
	const url = quizUrl(renderCard(['Forces']));
	assert.equal(url.pathname, '/c/ABC123/quiz');
	assert.deepEqual(url.searchParams.getAll('topic'), ['Motion, energy & momentum']);
});
