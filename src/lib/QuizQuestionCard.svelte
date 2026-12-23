<script lang="ts">
	import type { QuizQuestion } from './quiz.ts';

	const SEPARATOR = ' · ';
	let { question, revealed }: { question: QuizQuestion; revealed: boolean } = $props();
</script>

<div class="qcard">
	<div class="topic" style:color={question.ink}>
		<span class="dot" style:background={question.dot}></span>
		{question.topic}{#if revealed}{SEPARATOR}{question.skill}{/if}
	</div>
	<p class="prompt">{question.prompt}</p>
	<div class="answer-slot">
		{#if revealed}
			<div class="answer shown" style:background={question.tint}>
				<span class="label" style:color={question.ink}>Answer</span>
				<p class="text">{question.answer}</p>
			</div>
		{/if}
	</div>
</div>

<style>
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
		font-weight: 800;
		font-size: var(--pf);
		flex: 1 1 auto;
		min-height: 0;
	}
	.answer-slot {
		flex: 0 0 calc(var(--u) * 13);
		display: flex;
		min-height: 0;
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
</style>
