<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { tick } from 'svelte';
	import type { PageProps } from './$types.js';

	import { nextQuizStep, prevQuizStep, quizStep } from '#lib/quiz.ts';

	let { data }: PageProps = $props();

	const items = $derived(data.items);
	const count = $derived(items.length);
	/* 2i = question i, 2i+1 = its answer, 2*count = exhausted. */
	let step = $state(0);
	let root: HTMLElement | undefined = $state();

	const at = $derived(quizStep(step, count));
	const current = $derived(items[at.index]);
	const cta = $derived(at.revealed ? 'Next question' : 'Show me');
	let reshuffling = $state(false);

	function next() {
		step = nextQuizStep(step, count);
	}
	function back() {
		step = prevQuizStep(step);
	}
	async function reshuffle() {
		reshuffling = true;
		try {
			await refreshAll();
			step = 0;
		} finally {
			reshuffling = false;
		}
	}
	function toggleFullscreen() {
		if (document.fullscreenElement) void document.exitFullscreen();
		// iPhone Safari lacks Element.requestFullscreen though the DOM types say it exists.
		// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
		else void document.documentElement.requestFullscreen?.();
	}

	function onkey(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey || count === 0) return;
		const k = e.key;
		if (k === ' ' || k === 'ArrowRight' || k === 'PageDown') {
			e.preventDefault();
			(document.activeElement as HTMLElement | null)?.blur();
			next();
		} else if (k === 'ArrowLeft' || k === 'Backspace' || k === 'PageUp') {
			e.preventDefault();
			back();
		} else if (k === 'f' || k === 'F') toggleFullscreen();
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
		// Read these so the effect re-runs when any of them changes.
		// eslint-disable-next-line @typescript-eslint/no-unused-expressions
		[step, items, root];
		void tick().then(fit);
	});
</script>

<svelte:head><title>Whiteboard quiz</title></svelte:head>
<svelte:window onkeydown={onkey} onresize={fit} />

{#if count === 0}
	<div class="page">
		<div class="card empty">
			<p style="margin: 0 0 12px;">
				There are no questions for those topics. Choose topics with taught skills on the class page.
			</p>
			<a class="btn ghost" href={resolve('/c/[code]', { code: data.code })}>Back to class</a>
		</div>
	</div>
{:else}
	<div class="stage" bind:this={root}>
		<header>
			<h1 class="badge">Whiteboard quiz</h1>
		</header>

		<main aria-live="polite">
			{#if at.exhausted}
				<section class="view enter" aria-label="All questions used">
					<div class="qcard center">
						<h2>That’s all of them</h2>
						<p class="done-text">
							Every question for these topics has come up. Reshuffle for a fresh order.
						</p>
						<div class="done-actions">
							<button class="cta" type="button" onclick={reshuffle} disabled={reshuffling}
								>Reshuffle</button
							>
							<a class="ghost link" href={resolve('/c/[code]', { code: data.code })}
								>Back to class</a
							>
						</div>
					</div>
				</section>
			{:else if current}
				{#key at.index}
					<section class="view enter" aria-label="Question {at.index + 1}">
						<div class="qcard">
							<div class="topic" style:color={current.ink}>
								<span class="dot" style:background={current.dot}></span>
								{current.topic}{#if at.revealed && current.skill}{` · ${current.skill}`}{/if}
							</div>
							<p class="prompt">{current.prompt}</p>
							<div class="answer-slot">
								{#if at.revealed}
									<div class="answer shown" style:background={current.tint}>
										<span class="label" style:color={current.ink}>Answer</span>
										<p class="text">{current.answer}</p>
									</div>
								{:else}
									<div class="cue"><kbd>Space</kbd> Show me</div>
								{/if}
							</div>
						</div>
					</section>
				{/key}
			{/if}
		</main>

		<footer>
			<button class="ghost" type="button" onclick={back} disabled={step === 0}>Back</button>
			<div class="spacer"></div>
			<span class="keys" aria-hidden="true">
				{#if at.exhausted}
					<kbd>F</kbd>fullscreen
				{:else if at.revealed}
					<kbd>Space</kbd>next question <kbd>←</kbd>back <kbd>F</kbd>fullscreen
				{:else}
					<kbd>Space</kbd>show me <kbd>←</kbd>back <kbd>F</kbd>fullscreen
				{/if}
			</span>
			{#if !at.exhausted}
				<button class="cta" type="button" onclick={next}>{cta}</button>
			{/if}
		</footer>
	</div>
{/if}

<style>
	.stage {
		--u: min(1vw, 1.7778vh); /* 1 unit = 1% of a 16:9 screen width */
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

	.qcard {
		flex: 1;
		min-height: 0;
		overflow: hidden;
		background: var(--surface);
		border-radius: calc(var(--u) * 2.2);
		padding: calc(var(--u) * 2.8) calc(var(--u) * 3.4);
		display: flex;
		flex-direction: column;
		gap: calc(var(--u) * 2);
	}
	.topic {
		display: flex;
		align-items: center;
		gap: calc(var(--u) * 0.9);
		font-size: calc(var(--u) * 1.4);
		font-weight: 800;
	}
	.dot {
		width: calc(var(--u) * 1.1);
		height: calc(var(--u) * 1.1);
		border-radius: 50%;
		flex-shrink: 0;
	}
	.prompt {
		margin: 0;
		line-height: 1.22;
		font-weight: 700;
	}
	.qcard .prompt {
		font-size: var(--pf);
		font-weight: 800;
		flex: 1 1 auto;
		min-height: 0;
	}
	.answer-slot {
		flex: 0 0 calc(var(--u) * 13);
		display: flex;
		min-height: 0;
	}
	.cue {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: calc(var(--u) * 0.8);
		border: calc(var(--u) * 0.18) dashed var(--line-3);
		border-radius: calc(var(--u) * 1.7);
		color: var(--muted);
		font-size: calc(var(--u) * 1.5);
		font-weight: 800;
	}
	.answer {
		flex: 1;
		border-radius: calc(var(--u) * 1.7);
		padding: calc(var(--u) * 1.6) calc(var(--u) * 2.5);
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: calc(var(--u) * 0.6);
		min-height: 0;
		overflow: hidden;
	}
	.answer.shown {
		animation: rise 0.3s ease both;
	}
	.answer .label {
		font-size: calc(var(--u) * 1.25);
		font-weight: 800;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}
	.answer .text {
		margin: 0;
		font-size: var(--pf);
		font-weight: 800;
		line-height: 1.2;
	}

	/* exhausted */
	.qcard.center {
		align-items: center;
		justify-content: center;
		text-align: center;
		gap: calc(var(--u) * 1.6);
	}
	.qcard h2 {
		margin: 0;
		font-size: calc(var(--u) * 3.4);
		font-weight: 800;
	}
	.done-text {
		margin: 0;
		font-size: calc(var(--u) * 1.7);
		font-weight: 700;
		color: var(--muted);
		max-width: calc(var(--u) * 62);
	}
	.done-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: calc(var(--u) * 1.2);
		margin-top: calc(var(--u) * 0.8);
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
	.ghost,
	.cta {
		height: calc(var(--u) * 4.1);
		padding: 0 calc(var(--u) * 1.9);
		border-radius: 999px;
		font-size: calc(var(--u) * 1.33);
		font-weight: 800;
		white-space: nowrap;
	}
	.ghost {
		border: calc(var(--u) * 0.16) solid var(--line-3);
		background: var(--surface);
		color: var(--accent-deep);
	}
	.ghost.link {
		display: inline-flex;
		align-items: center;
		text-decoration: none;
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
	.cta:disabled {
		opacity: 0.6;
		cursor: default;
	}
	.qcard .cta {
		font-size: calc(var(--u) * 1.5);
		height: calc(var(--u) * 4.8);
		padding: 0 calc(var(--u) * 2.6);
	}

	@media (prefers-reduced-motion: reduce) {
		.stage :global(*),
		.stage :global(*::before),
		.stage :global(*::after) {
			animation: none !important;
			transition: none !important;
		}
	}
</style>
