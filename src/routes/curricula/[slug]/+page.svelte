<script lang="ts">
	import { resolve } from '$app/paths';
	import { CHECKLIST_PROGRAM, COLLEGES, normalizeCourseCode, unlockedBy, UPLB_PROGRAMS } from '#lib/curriculum.ts';
	import Seo from '#lib/components/Seo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHead from '#lib/components/PageHead.svelte';

	let { data } = $props();

	const SEMS = ['1', '2', 'midyear'];
	const SEM_NAMES: Record<string, string> = { '1': '1st sem', '2': '2nd sem', midyear: 'Midyear' };
	const YEARS = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];

	const code = $derived(CHECKLIST_PROGRAM[data.slug]);
	const program = $derived(code ? UPLB_PROGRAMS[code] : undefined);
	const terms = $derived(
		[...Map.groupBy(program?.majorCourses ?? [], (c) => `${c.year}${SEMS.indexOf(String(c.sem))}`)].sort(([a], [b]) =>
			a.localeCompare(b)
		)
	);
	const total = $derived(program?.totalUnitsRequired);
	const unlocks = $derived(unlockedBy(program?.majorCourses ?? []));
</script>

<Seo
	title="{data.name} Curriculum Checklist | UPLB | Elbi GradeSim"
	description="{data.name} at UPLB ({COLLEGES[data.college]}). Every course by year and sem with units and prerequisites{total ? `, ${total} units in all` : ''}. Plan it sem by sem in Elbi GradeSim."
	path="/curricula/{data.slug}/"
	image="og-curricula.jpg"
	imageAlt="{data.name} checklist in Elbi GradeSim"
/>

<div class="wrap">
	<PageHead title="{data.name} checklist">{COLLEGES[data.college]}, UPLB</PageHead>

	<div class="bar">
		{#if code}
			<a class="btn btn-primary" href="{resolve('/')}?program={code}#planner">Plan {data.name} in GradeSim</a>
		{/if}
		<a class="btn btn-secondary" href="{resolve('/')}curricula/{data.college}/{data.slug}-1.png" target="_blank" rel="external noopener">Open full image<Icon name="external" size={16} /></a>
	</div>

	{#each terms as [term, courses] (term)}
		<section class="term">
			<h2>{YEARS[+term[0]]} year, {SEM_NAMES[SEMS[+term[1]]]}</h2>
			<div class="table-wrap">
				<table>
					<thead><tr><th class="code">Course</th><th>Title</th><th class="num">Units</th><th class="pre">Prereqs</th><th class="unlocks">Unlocks</th></tr></thead>
					<tbody>
						{#each courses as c (c.code)}
							{@const unlocked = unlocks.get(normalizeCourseCode(c.code))}
							<tr>
								<td class="code">{c.code}</td>
								<td>{c.title}</td>
								<td class="num">{c.units}</td>
								<td class="pre">{c.prereqs?.length ? c.prereqs.join(', ') : '—'}</td>
								<td class="unlocks">{unlocked?.length ? unlocked.join(', ') : '—'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/each}

	<div class="pages">
		{#each Array.from({ length: data.pages }, (_, i) => i + 1) as n (n)}
			<img src="/curricula/{data.college}/{data.slug}-{n}.png" alt="{data.name} checklist, page {n}" loading="lazy" decoding="async" />
		{/each}
	</div>
</div>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 12px;
		margin-top: 16px;
	}

	.term {
		margin-top: 24px;
	}

	.term h2 {
		font-size: 1.05rem;
		margin-bottom: 8px;
	}

	.table-wrap {
		overflow-x: auto;
	}

	table {
		width: 100%;
		min-width: 34rem;
		table-layout: fixed;
		border-collapse: collapse;
		font-size: 0.95rem;
	}

	th,
	td {
		padding: 8px 4px;
		overflow-wrap: anywhere;
		border-top: 1px solid var(--border);
		text-align: left;
		vertical-align: top;
	}

	th {
		font-weight: 600;
		color: var(--ink);
	}

	.code {
		width: 16%;
		font-weight: 500;
	}

	.num {
		width: 3.25rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.pre,
	.unlocks {
		width: 20%;
		padding-left: 12px;
	}

	.pages {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 32px;
	}

	.pages img {
		display: block;
		width: 100%;
		height: auto;
		border-radius: var(--radius-sm);
		background: white;
	}
</style>
