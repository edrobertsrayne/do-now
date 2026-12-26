<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { tick, untrack } from 'svelte';
	import type { PageProps } from './$types.js';

	import QuizQuestionCard from '#lib/QuizQuestionCard.svelte';
	import { quizOrder } from '#lib/quiz.ts';
	import {
		START,
		advance,
		back,
		drop,
		isDone,
		isRevealed,
		quizKey,
		type QuizFlow
	} from '#lib/quizFlow.ts';

	let { data }: PageProps = $props();

	/* The load already shuffled; do not shuffle again during hydration. */
	let order = $state(untrack(() => data.questions));
	let flow = $state<QuizFlow>(START);
	let round = $state(0);
	let root: HTMLElement | undefined = $state();

	const count = $derived(order.length);
	const done = $derived(isDone(flow, count));
	const revealed = $derived(isRevealed(flow));
	const current = $derived(order[flow.pos]);

	function next() {
		flow = advance(flow, count);
	}
	function goBack() {
		flow = back(flow);
	}
	function reshuffle() {
		order = quizOrder(data.questions);
		flow = START;
		round += 1;
	}

	let muteFailed = $state(false);

	/* Take the muted question out in place, keeping the rest of the running order. */
	const muteQuestion: SubmitFunction = ({ formData }) => {
		const id = formData.get('question');
		muteFailed = false;
		return async ({ result, update }) => {
			if (result.type !== 'success') {
				muteFailed = true;
				return;
			}
			const index = order.findIndex((q) => q.id === id);
			if (index >= 0) {
				order = order.filter((_, i) => i !== index);
				flow = drop(flow, index);
			}
			/* Reloads the questions so Reshuffle leaves it out too. */
			await update({ reset: false });
		};
	};

	async function toggleFullscreen() {
		try {
			if (document.fullscreenElement) await document.exitFullscreen();
			// iPhone Safari lacks Element.requestFullscreen though the DOM types say it exists.
			// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
			else await document.documentElement.requestFullscreen?.();
		} catch {
			/* The browser refused fullscreen: keep the quiz running in the window. */
		}
	}

	async function exitQuiz(e: MouseEvent) {
		/* Out of fullscreen, or opening in a new tab: the link does the job itself. */
		if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || !document.fullscreenElement) return;
		e.preventDefault();
		try {
			await document.exitFullscreen();
		} catch {
			/* Leave the quiz even if the browser will not leave fullscreen. */
		}
		await goto(resolve('/c/[code]', { code: data.code }));
	}

	function onkey(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		/* Space on the focused exit link or Mute button must not also move the quiz on. */
		if (e.key === ' ' && (e.target as Element).closest('.exit, .mute')) return;
		const action = quizKey(e.key);
		if (!action) return;
		if (action === 'fullscreen') {
			if (!e.repeat) void toggleFullscreen();
			return;
		}
		/* On the end screen leave Space alone unless Reshuffle itself has focus. */
		if (done && action !== 'back') return;
		e.preventDefault();
		if (e.repeat) return;
		(document.activeElement as HTMLElement | null)?.blur();
		if (action === 'back') goBack();
		else next();
	}

	/* Shrink text until it fits its box (down to a legibility floor) rather than scrolling.
	   Sizes are in units of --u, which is 1% of a 16:9 screen width. */
	function fit() {
		if (!root) return;
		const u = Math.min(innerWidth / 100, innerHeight / 56.25);
		const run = (box: HTMLElement, start: number, min: number, overflows: () => boolean) => {
			let s = start;
			box.style.setProperty('--pf', `${s * u}px`);
			while (s > min && overflows()) {
				s *= 0.95;
				box.style.setProperty('--pf', `${s * u}px`);
			}
		};
		const card = root.querySelector<HTMLElement>('.qcard');
		const qp = card?.querySelector<HTMLElement>('.prompt');
		if (card && qp) run(card, 3.8, 2.2, () => qp.scrollHeight > qp.clientHeight + 1);
		const ans = root.querySelector<HTMLElement>('.answer.shown');
		if (ans) run(ans, 3.2, 1.8, () => ans.scrollHeight > ans.clientHeight + 1);
	}

	$effect(() => {
		// Read these so the effect re-runs when the flow, order or stage changes.
		// eslint-disable-next-line @typescript-eslint/no-unused-expressions
		[flow, order, round, root];
		void tick().then(fit);
	});
</script>

<svelte:head><title>Whiteboard Quiz</title></svelte:head>
<svelte:window onkeydown={onkey} onresize={fit} />

<a class="exit" href={resolve('/c/[code]', { code: data.code })} onclick={exitQuiz}>Exit quiz</a>

{#if count === 0}
	<div class="stage empty">
		<main class="empty-view">
			<div class="end">
				<p class="prompt">No questions to show. Choose at least one topic you have taught.</p>
			</div>
		</main>
	</div>
{:else}
	<div class="stage" bind:this={root}>
		<header>
			<h1 class="badge">Whiteboard Quiz</h1>
		</header>

		<main aria-live="polite">
			{#key `${round}:${flow.pos}`}
				{#if done}
					<section class="view enter" aria-label="Quiz finished">
						<div class="qcard end">
							<p class="prompt">You've used every question.</p>
						</div>
					</section>
				{:else if current}
					<section class="view enter" aria-label="Question {flow.pos + 1}">
						<QuizQuestionCard question={current} {revealed} />
					</section>
				{/if}
			{/key}
		</main>

		<footer>
			{#if done}
				<div class="spacer"></div>
				<span class="keys" aria-hidden="true"><kbd>F</kbd>fullscreen</span>
				<button class="cta" type="button" onclick={reshuffle}>Reshuffle</button>
			{:else}
				<button class="ghost" type="button" onclick={goBack} disabled={flow.pos === 0}>Back</button>
				{#if current}
					<form method="POST" action="?/mute" use:enhance={muteQuestion}>
						<input type="hidden" name="question" value={current.id} />
						<button class="ghost mute" type="submit">Mute question</button>
					</form>
				{/if}
				{#if muteFailed}<span role="alert">Could not mute. Try again.</span>{/if}
				<div class="spacer"></div>
				<span class="keys" aria-hidden="true">
					<kbd>Space</kbd>{revealed ? 'next question' : 'show me'} <kbd>←</kbd>back
					<kbd>F</kbd>fullscreen
				</span>
				<button class="cta" type="button" onclick={next}
					>{revealed ? 'Next question' : 'Show me'}</button
				>
			{/if}
		</footer>
	</div>
{/if}

<style>
	.stage,
	.exit {
		--u: min(1vw, 1.7778vh); /* 1 unit = 1% of a 16:9 screen width */
	}
	.stage {
		position: fixed;
		inset: 0;
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		padding: calc(var(--u) * 2.2) calc(var(--u) * 3.1) calc(var(--u) * 1.7);
		gap: calc(var(--u) * 1.4);
		font-family: Nunito, system-ui, sans-serif;
		font-weight: 700;
		line-height: normal;
		color: var(--ink);
		background: var(--ground);
		overflow: hidden;
	}
	.stage.empty {
		grid-template-rows: minmax(0, 1fr);
		/* No header here: keep the same space clear for the exit link. */
		padding-top: calc(var(--u) * 10.6);
	}
	button {
		font: inherit;
		color: inherit;
		cursor: pointer;
	}
	.stage :focus-visible {
		outline: calc(var(--u) * 0.25) solid var(--accent);
		outline-offset: calc(var(--u) * 0.2);
	}
	.spacer {
		flex: 1;
	}

	/* header */
	header {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 1.4);
		min-height: calc(var(--u) * 7);
	}
	.badge {
		margin: 0;
		font-size: calc(var(--u) * 2.65);
		font-weight: 800;
		line-height: 1.2;
		color: #fff;
		background: var(--accent);
		padding: calc(var(--u) * 0.47) calc(var(--u) * 1.7);
		border-radius: 999px;
		white-space: nowrap;
	}

	main {
		position: relative;
		min-height: 0;
	}
	.view {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.view.enter {
		animation: rise 0.35s ease both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(calc(var(--u) * 1));
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	/* end screen and empty state */
	.end {
		flex: 1;
		min-height: 0;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: calc(var(--u) * 2.4);
		text-align: center;
		background: var(--surface);
		border-radius: calc(var(--u) * 2.2);
		padding: calc(var(--u) * 2.8) calc(var(--u) * 3.4);
	}
	.end .prompt {
		margin: 0;
		font-size: var(--pf);
		font-weight: 800;
		line-height: 1.22;
		flex: 0 1 auto;
		min-height: 0;
	}
	.empty-view {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	/* footer */
	footer {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 1);
		min-height: calc(var(--u) * 4.1);
		font-size: calc(var(--u) * 1.25);
		color: var(--muted);
	}
	.keys {
		display: inline-flex;
		align-items: center;
		gap: calc(var(--u) * 0.6);
		margin-right: calc(var(--u) * 0.6);
	}
	kbd {
		font:
			800 calc(var(--u) * 1.1) Nunito,
			system-ui,
			sans-serif;
		background: var(--surface);
		padding: calc(var(--u) * 0.3) calc(var(--u) * 0.8);
		border-radius: calc(var(--u) * 0.6);
		margin-left: calc(var(--u) * 0.5);
		color: var(--ink);
	}
	/* exit link: sits at the right of the header, above every stage */
	.exit {
		position: fixed;
		z-index: 1;
		top: calc(var(--u) * 3.65);
		right: calc(var(--u) * 3.1);
		display: inline-flex;
		align-items: center;
		font-family: Nunito, system-ui, sans-serif;
		line-height: normal;
		text-decoration: none;
	}
	.exit:focus-visible {
		outline: calc(var(--u) * 0.25) solid var(--accent);
		outline-offset: calc(var(--u) * 0.2);
	}

	.exit,
	.ghost,
	.cta {
		height: calc(var(--u) * 4.1);
		padding: 0 calc(var(--u) * 1.9);
		border-radius: 999px;
		font-size: calc(var(--u) * 1.33);
		font-weight: 800;
		white-space: nowrap;
	}
	.exit,
	.ghost {
		border: calc(var(--u) * 0.16) solid var(--line-3);
		background: var(--surface);
		color: var(--accent-deep);
	}
	.ghost:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.cta {
		border: 0;
		background: var(--accent);
		color: #fff;
		padding: 0 calc(var(--u) * 2.3);
	}

	@media (prefers-reduced-motion: reduce) {
		.stage,
		.stage :global(*),
		.stage :global(*::before),
		.stage :global(*::after) {
			animation: none !important;
			transition: none !important;
		}
	}
</style>
