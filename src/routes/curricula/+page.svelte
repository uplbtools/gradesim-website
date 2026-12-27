<script lang="ts">
	import { resolve } from '$app/paths';
	import { CHECKLIST_PROGRAM, programsByCollege } from '#lib/curriculum.ts';
	import Seo from '#lib/components/Seo.svelte';
	import PageHead from '#lib/components/PageHead.svelte';

	const slugs = new Map(Object.entries(CHECKLIST_PROGRAM).map(([slug, code]) => [code, slug]));
	const groups = programsByCollege();
	let search: HTMLInputElement;
	let query = $state('');
	let term = $derived(query.trim().toLowerCase().replaceAll(' ', ''));
	let matches = $derived(groups.map((group) => ({
		...group,
		programs: group.programs.filter((p) => [p.name, p.name.replace('Bachelor of ', 'BS '), p.code, p.college, group.name].some((value) =>
			value.toLowerCase().replaceAll(' ', '').includes(term)))
	})).filter((group) => group.programs.length));

	function shortcut(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			search.focus();
			search.select();
		}
	}
</script>

<svelte:window onkeydown={shortcut} />

<Seo
	title="UPLB Curriculum Checklists by College | Course & Degree Planner | Elbi GradeSim"
	description="Browse official UPLB undergraduate curriculum checklists across CAS, CAFS, CDC, CEM, CEAT, CFNR, CHE, and CVM. Open any degree program in the Elbi GradeSim course planner and shifting calculator."
	ogTitle="UPLB curriculum checklists | Elbi GradeSim"
	ogDescription="Browse official UPLB undergraduate curriculum checklists by college. Open any degree program in the Elbi GradeSim planner."
	keywords="UPLB curriculum checklists, UPLB degree programs, UPLB course planner, UPLB shifting calculator, CAS, CAFS, CDC, CEM, CEAT, CFNR, CHE, CVM, Elbi GradeSim"
	path="/curricula/"
	image="og-curricula.jpg"
	imageAlt="Elbi GradeSim preview showing UPLB undergraduate curriculum checklists"
/>

<div class="wrap">
	<PageHead title="UPLB program checklists">
		Open a checklist to see the courses or plan your semesters.
	</PageHead>

	<input class="input" type="search" aria-label="Search programs" placeholder="Search by program or college" aria-keyshortcuts="Control+k Meta+k" bind:this={search} bind:value={query} />

	{#each matches as group (group.college)}
		<section class="college" aria-labelledby="c-{group.college}">
			<h2 id="c-{group.college}">{group.name}</h2>
			<ul>
				{#each group.programs as program (program.code)}
					{@const slug = slugs.get(program.code)}
					<li>
						{#if slug && program.available}
							<a class="program" href="{resolve('/')}curricula/{slug}/">{program.name}</a>
						{:else}
							<span class="program">{program.name} <small>Checklist unavailable</small></span>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{:else}
		<p role="status">No programs match your search.</p>
	{/each}
</div>

<style>
	.input {
		width: min(100%, 32rem);
		min-height: 44px;
	}

	small {
		color: var(--muted);
	}

	.college {
		margin-top: 24px;
	}

	.college h2 {
		font-size: 1.15rem;
		margin-bottom: 12px;
	}

	.college ul {
		list-style: none;
		padding: 0;
		columns: 280px;
		column-gap: 32px;
	}

	.college li {
		break-inside: avoid;
		border-top: 1px solid var(--border);
	}

	.program {
		width: 100%;
		min-height: 44px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 8px 4px;
		font-weight: 500;
		color: var(--ink);
		text-decoration: none;
	}

	a.program:hover {
		color: var(--brand);
	}
</style>
