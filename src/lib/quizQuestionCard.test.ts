import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import type { Component } from 'svelte';
import type { render as svelteRender } from 'svelte/server';
import { createServer, type ViteDevServer } from 'vite';
import type { QuizQuestion } from './quiz.ts';

let vite: ViteDevServer;
let render: typeof svelteRender;
let Card: Component<{ question: QuizQuestion; revealed: boolean }>;

const question: QuizQuestion = {
	id: 'force-unit',
	skillId: 'units',
	prompt: 'State the unit of force.',
	answer: 'The newton.',
	topic: 'Forces',
	skill: 'Units of force',
	dot: '#112233',
	tint: '#ddeeff',
	ink: '#445566'
};

function html(revealed: boolean): string {
	return render(Card, { props: { question, revealed } }).body;
}

/** Rendered text with Svelte's SSR anchor comments removed. */
function text(revealed: boolean): string {
	return html(revealed).replace(/<!--[\s\S]*?-->/g, '');
}

before(async () => {
	// Load Svelte's server renderer and the component through the same Vite server so
	// both share one Svelte runtime instance (importing svelte/server directly does not).
	vite = await createServer({
		configFile: false,
		// Own cache: parallel test processes invalidate a shared one.
		cacheDir: 'node_modules/.vite/test-quiz-question-card',
		plugins: [svelte()],
		appType: 'custom',
		logLevel: 'silent',
		server: { middlewareMode: true, hmr: false, ws: false }
	});
	const server = (await vite.ssrLoadModule('svelte/server')) as {
		render: typeof svelteRender;
	};
	render = server.render;
	const card = (await vite.ssrLoadModule('/src/lib/QuizQuestionCard.svelte')) as {
		default: Component<{ question: QuizQuestion; revealed: boolean }>;
	};
	Card = card.default;
});

after(async () => {
	await vite.close();
});

test('hidden card shows the prompt and topic but not the skill or answer', () => {
	const body = html(false);
	assert.match(body, /State the unit of force\./);
	assert.match(body, /Forces/);
	assert.ok(!body.includes('Units of force'), 'skill leaked while hidden');
	assert.ok(!body.includes('The newton.'), 'answer leaked while hidden');
	assert.ok(!body.includes('Answer'), 'answer label leaked while hidden');
	assert.match(body, /class="[^"]*answer-slot[^"]*"/, 'answer slot should reserve space');
});

test('revealed card shows topic, skill and answer', () => {
	const body = html(true);
	assert.match(text(true), /Forces · Units of force/);
	assert.match(text(true), /State the unit of force\./);
	assert.match(text(true), /The newton\./);
	assert.match(text(true), /Answer/);
	assert.match(body, /answer-slot/);
});

test('the answer is only in the markup once revealed', () => {
	assert.equal(html(false).includes('The newton.'), false);
	assert.equal(html(true).includes('The newton.'), true);
});
