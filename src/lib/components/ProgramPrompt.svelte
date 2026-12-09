<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { programsByCollege } from '#lib/curriculum.ts';

	const groups = programsByCollege();
</script>

<label class="pick">
	<span>Pick your degree program</span>
	<select class="select" onchange={(e) => app.selectProgram(e.currentTarget.value)}>
		<option value="" selected disabled hidden>Degree program</option>
		{#each groups as g (g.college)}
			<optgroup label={g.name}>
				{#each g.programs as p (p.code)}
					<option value={p.code} disabled={!p.available}>{p.available ? p.name : `${p.name}, coming soon`}</option>
				{/each}
			</optgroup>
		{/each}
	</select>
	<small>Latin honors, Target and the Planner follow its checklist.</small>
</label>

<style>
	.pick {
		display: grid;
		gap: 6px;
		max-width: 26rem;
		margin: 12px 0 16px;
		font-weight: 600;
	}
	small {
		font-size: 0.875rem;
		font-weight: 400;
		color: var(--muted);
	}
</style>
