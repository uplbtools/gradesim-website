<script lang="ts">
	import { onMount } from 'svelte';
	import { upcomingEnlistmentDates } from '#lib/enlistment-dates.ts';

	// The page is prerendered, so the dates are filtered again in the browser.
	let dates = $state(upcomingEnlistmentDates(new Date()));
	let open = $state(false);
	onMount(() => {
		dates = upcomingEnlistmentDates(new Date());
		open = matchMedia('(min-width: 48.0625rem)').matches;
	});
</script>

{#if dates.length}
	<details class="enlistment-dates" bind:open>
		<summary>
			<strong>Enlistment schedule</strong>
			{#if !open}<span class="when">{dates[0]?.label}, {dates[0]?.when}</span>{/if}
		</summary>
		<dl>
			{#each dates as date (date.label)}
				<div><dt>{date.label}</dt><dd>{date.when}</dd></div>
			{/each}
		</dl>
	</details>
{/if}

<style>
	details {
		margin-bottom: 16px;
		padding: 0 16px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-elevated);
	}

	summary {
		padding: 12px 0;
		cursor: pointer;
	}

	.when {
		display: block;
		font-size: 0.85rem;
		color: var(--muted);
	}

	dl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 12px 16px;
		margin: 0;
		padding-bottom: 16px;
	}

	dt {
		font-size: 0.85rem;
		color: var(--muted);
	}

	dd {
		margin: 0;
		font-weight: 600;
	}
</style>
