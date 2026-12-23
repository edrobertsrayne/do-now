import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import type { Component } from 'svelte';
import { createServer } from 'vite';

const vite = await createServer({
	// Each SSR test file needs its own cache: parallel test processes invalidate a shared one.
	cacheDir: 'node_modules/.vite/test-quiz-page',
	server: { middlewareMode: true, hmr: false, ws: false },
	appType: 'custom',
	logLevel: 'error'
});
after(() => vite.close());

// Render through Vite too, or two Svelte copies load and rendering throws.
const { render } = (await vite.ssrLoadModule('svelte/server')) as typeof import('svelte/server');

type Props = { data: { code: string; questions: object[] } };

const Page = (await vite.ssrLoadModule('/src/routes/c/[code]/quiz/+page.svelte'))
	.default as Component<Props>;

const question = { id: 'q', topic: 'Forces', prompt: 'Unit of force?', answer: 'The newton.' };

test('the quiz has exactly one exit link to its class page, with or without questions', () => {
	for (const questions of [[question], []]) {
		const body = render(Page, { props: { data: { code: 'ABCD2345', questions } } }).body;
		const links = [...body.matchAll(/<a\b[^>]*>Exit quiz<\/a>/g)].map((m) => m[0]);
		assert.equal(links.length, 1);
		assert.match(links[0] ?? '', /href="[^"]*\/c\/ABCD2345"/);
	}
});
