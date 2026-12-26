<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types.js';
	let { data }: PageProps = $props();
</script>

<svelte:head><title>Flagged questions · Do Now</title></svelte:head>

<div class="page">
	<div class="wrap" style="max-width: 880px;">
		<h1>Flagged questions</h1>
		<p class="muted">
			Fix or delete a question in the bank editor, then mark it reviewed. Classes that muted it keep
			it muted.
		</p>

		{#if data.flagged.length === 0}
			<div class="card">Nothing to review.</div>
		{/if}

		<ul>
			{#each data.flagged as f (`${f.course}/${f.questionId}`)}
				<li class="card">
					<div class="muted meta">
						<span>{f.courseName}</span>
						<span>{f.topic}</span>
						<span>{f.skill}</span>
						<span>{f.questionId}</span>
					</div>
					{#if f.question}
						<strong>{f.question.prompt}</strong>
						<span>{f.question.answer}</span>
					{:else}
						<em>No longer in the question bank.</em>
					{/if}
					<div class="muted meta">
						<span>Muted by {f.classes} class{f.classes === 1 ? '' : 'es'}</span>
						<span>since {new Date(f.firstFlagged).toLocaleDateString('en-GB')}</span>
						{#if f.question}<span>{f.question.status}</span>{/if}
					</div>
					<form method="POST" action="?/reviewed" use:enhance>
						<input type="hidden" name="course" value={f.course} />
						<input type="hidden" name="question" value={f.questionId} />
						<button class="btn ghost small" type="submit">Mark reviewed</button>
					</form>
				</li>
			{/each}
		</ul>
	</div>
</div>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		font-size: 13px;
	}
</style>
