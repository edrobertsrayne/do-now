<script lang="ts">
	import { resolve } from '$app/paths';

	let {
		code,
		topics,
		skills,
		off = $bindable<string[]>([])
	}: {
		code: string;
		topics: { name: string; dot: string }[];
		skills: { topic: string; taught: boolean; questions: number }[];
		off?: string[];
	} = $props();

	// Topics worth quizzing on: at least one skill that is taught and has questions.
	const listed = $derived(
		topics.filter((t) => skills.some((s) => s.topic === t.name && s.taught && s.questions > 0))
	);
	const chosen = $derived(listed.filter((t) => !off.includes(t.name)));
</script>

<section class="card quiz" aria-labelledby="quiz-heading">
	<h2 id="quiz-heading">Whiteboard Quiz</h2>

	<form method="GET" autocomplete="off" action="{resolve('/c/[code]', { code })}/quiz">
		{#if listed.length > 0}
			<p class="hint">Choose which topics to quiz.</p>
			<ul>
				{#each listed as t (t.name)}
					<li>
						<label class="quiz-topic">
							<input
								type="checkbox"
								name="topic"
								value={t.name}
								checked={!off.includes(t.name)}
								onchange={(e) => {
									off = e.currentTarget.checked
										? off.filter((n) => n !== t.name)
										: [...off, t.name];
								}}
							/>
							<span class="dot" style:background={t.dot}></span>
							<span class="name">{t.name}</span>
						</label>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="hint">Tick at least one skill you have taught to start a quiz.</p>
		{/if}

		<button class="btn" type="submit" disabled={chosen.length === 0}>Start</button>
	</form>
</section>

<style>
	.quiz {
		flex: 1 1 100%;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.quiz h2 {
		margin: 0;
		font-size: 20px;
		line-height: 1.2;
	}
	.hint {
		margin: 0 0 8px;
		font-size: 14px;
		color: var(--muted);
	}
	.quiz form {
		display: flex;
		flex-direction: column;
		gap: 12px;
		align-items: flex-start;
	}
	.quiz ul {
		list-style: none;
		margin: 0;
		padding: 0;
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.quiz-topic {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		padding: 8px 12px;
		border-radius: var(--r-row);
		font-size: 15px;
		font-weight: 700;
		cursor: pointer;
		background: var(--field);
	}
	.quiz-topic input {
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--accent);
		flex-shrink: 0;
	}
	.quiz-topic .dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex-shrink: 0;
	}
	.quiz-topic .name {
		flex-grow: 1;
		line-height: 1.25;
	}
</style>
