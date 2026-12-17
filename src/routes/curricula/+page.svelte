<script lang="ts">
	import { resolve } from '$app/paths';
	import { CHECKLISTS, COLLEGES } from '#lib/curriculum.ts';
	import Seo from '#lib/components/Seo.svelte';
	import PageHead from '#lib/components/PageHead.svelte';
</script>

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
		Official checklists for undergraduate programs, grouped by college. Open one to see its courses, or plan it sem by sem in GradeSim.
	</PageHead>

	{#each Object.entries(CHECKLISTS) as [college, programs] (college)}
		<section class="college" aria-labelledby="c-{college}">
			<h2 id="c-{college}">{COLLEGES[college]}</h2>
			<ul>
				{#each programs as [name, slug] (slug)}
					<li>
						<a class="program" href="{resolve('/')}curricula/{slug}/">{name}</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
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

	.program:hover {
		color: var(--brand);
	}
</style>
