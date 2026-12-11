<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { groupCourses, groupGWA, honorFor, lightSems, standingFor, scholarFor, scholarHolds } from '#lib/grades.ts';
	import { compute, DEFAULT_PLANNER_OPTIONS, summary } from '#lib/planner.ts';
	import { amisCourses, gwaOutlook, remainingRequirements } from '#lib/requirements.ts';
	import Icon from './Icon.svelte';

	const g = $derived(app.gwa);
	const programUnits = $derived(Number(app.program.totalUnitsRequired) || 0);
	const latestSem = $derived.by(() => {
		for (const group of groupCourses(app.courses, 'term')) {
			const result = groupGWA(group.courses, app.excluded);
			if (result.gwa > 0) return { label: group.label, gwa: result.gwa, scholar: scholarHolds(app.courses).has(group.key) ? null : scholarFor(result) };
		}
		return null;
	});
	const model = $derived(app.model);
	const passed = $derived(amisCourses(app.grades).filter((r) => r.result === 'passed'));
	const surplus = $derived(app.surplus);
	const need = $derived.by(() => {
		if (!model || !(g.gwa > 0)) return '';
		const left = remainingRequirements(model.courses, passed, { substitutions: app.s.substitutions, overrides: app.s.customCourseStatus }).gwaUnits;
		if (left <= 0) return '';
		const best = gwaOutlook(honors.gwa, honors.totalUnits, left, 1.75).bestHonor;
		if (!best) return 'No Latin honor is in reach now.';
		const o = gwaOutlook(honors.gwa, honors.totalUnits, left, best[1]);
		return o.status === 'any-pass' ? `${best[0]} holds if you pass everything left.` : `${best[0]} needs an average of ${o.required!.toFixed(2)} or better from here.`;
	});
	const needParts = $derived(need.match(/^(.*?)( needs an average of )(\d+\.\d+)( or better from here\.)$/));
	const grad = $derived(
		model
			? summary(
					compute(model, {
						gradesData: app.grades,
						substitutions: app.s.substitutions,
						customCourseStatus: app.s.customCourseStatus,
						plannerPins: app.s.plannerPins,
						plannerPetitions: app.s.plannerPetitions,
						plannerOptions: app.s.plannerOptions ?? DEFAULT_PLANNER_OPTIONS,
						whatif: null
					})
				).headline
			: ''
	);
	const honors = $derived(app.honorsGwa);
	const honor = $derived(app.needsProgram ? null : honorFor(honors.gwa, honors.totalUnits));
	const light = $derived(honor ? lightSems(app.courses) : []);
	const standing = $derived(standingFor(app.courses));
	const STANDING = {
		warning: "Under UPLB's rules on scholastic standing, that gets a warning from your Dean.",
		probation: 'That puts you on probation next sem, and your Dean may limit your load. Passing more than half your units next sem lifts it.',
		dropped: "Under UPLB's rules that can drop you from your college. Talk to your College Secretary about readmission.",
		barred: "Under UPLB's rules that can bar you from readmission. Talk to your College Secretary soon."
	};
</script>

<section class="summary" aria-label="Your GWA">
	<div class="screenshot-summary">
	<h2 class="gwa">
		{#if g.gwa > 0}GWA <span data-testid="gwa">{g.gwa.toFixed(4)}</span>{:else}<span data-testid="gwa">No grades yet</span>{/if}
		{#if honor && !surplus.length}{@render badge()}{/if}
	</h2>
	{#if latestSem}
		<p class="latest-sem" data-testid="latest-sem-gwa">
			<span>Latest sem GWA</span>
			<strong>{latestSem.gwa.toFixed(4)}</strong>
			<span class="latest-term">{latestSem.label}{#if latestSem.scholar} <strong class="scholar">{latestSem.scholar}</strong>{/if}</span>
		</p>
	{/if}
	</div>
	{#if surplus.length}
		<p class="honors-line">
			GWA for Latin honors <strong data-testid="honors-gwa">{honors.gwa.toFixed(4)}</strong>
			{#if honor}{@render badge()}{/if}
		</p>
		<details class="sub left-out">
			<summary>Your {surplus.length} extra {surplus.length === 1 ? "elective doesn't" : "electives don't"} count for honors</summary>
			Latin honors count only the courses your program requires, so {surplus.map((r) => r.code).join(', ')} {surplus.length === 1 ? 'is' : 'are'} left out.
		</details>
	{/if}
	<div class="summary-results">
		{#if need}<div class="result" data-testid="honors-need"><div class="result-copy"><span>{#if needParts}For {needParts[1]}{:else}Latin honors{/if}</span><strong>{#if needParts}{needParts[3]} average or better{:else}{need}{/if}</strong></div><a href="#whatif">Set a target</a></div>{/if}
		{#if grad}<div class="result" data-testid="grad-line"><div class="result-copy"><span>Graduate</span><strong>{grad.startsWith('Graduate ') ? grad.slice(9) : grad}</strong></div><a href="#planner">See your plan</a></div>{/if}
		<div class="result units-result">
			<div class="result-copy"><span>Units passed</span><strong>{g.passedUnits}{#if programUnits}/{programUnits}{/if}</strong></div>
			{#if g.excludedCount}<span>{g.excludedUnits} left out</span>{/if}
			{#if programUnits}<progress class="units-progress" max={programUnits} value={Math.min(g.passedUnits, programUnits)} aria-label={`Units passed toward ${app.program.name}`}>{g.passedUnits} of {programUnits}</progress>{/if}
		</div>
	</div>
	<p class="sub">This estimate is unofficial. Check it with the OUR.</p>
	{#if standing}
		<p class="sub" data-testid="standing">
			{standing.low} of {standing.units} units in {standing.label} got grades below 3.00. {STANDING[standing.level]}
		</p>
	{/if}
	{#if light.length}
		<p class="sub" data-testid="light-sems">
			{light.map((s) => `${s.label} had ${s.units} units`).join(', and ')}. Latin honors need at least 15 units each sem, or the checklist's load when it's lower, unless your college accepted a reason such as health.
		</p>
	{/if}
</section>

{#snippet badge()}
	<span class="honor {honor?.key}"><Icon name="award" />In {honor?.name.toLowerCase()} range</span>
{/snippet}

<style>
	.summary {
		margin: 6px 0 4px;
	}

	.gwa {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 12px;
		font-family: var(--font-display);
		font-weight: 800;
		font-size: clamp(1.6rem, 3.2vw, 2.4rem);
		line-height: 1.15;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	.screenshot-summary { padding: 20px; border-radius: var(--radius-md); background: var(--bg-elevated); border: 1px solid var(--border); }
	.latest-term .scholar { color: var(--brand); font-size: inherit; margin-left: 8px; }

	.latest-sem {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: baseline;
		gap: 2px 12px;
		margin: 16px 0 0;
		padding: 14px 0 0;
		border-top: 1px solid var(--border);
		font-variant-numeric: tabular-nums;
	}

	.latest-sem strong {
		grid-column: 2;
		grid-row: 1 / span 2;
		color: var(--brand);
		font-size: 1.25rem;
	}

	.latest-term {
		color: var(--muted);
		font-size: 0.88rem;
	}

	.honors-line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		margin: 2px 0 4px;
		font-weight: 600;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	.left-out summary {
		cursor: pointer;
	}

	.honor {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 3px 10px;
		border-radius: var(--radius-pill);
		border: 1px solid var(--brand-line);
		background: var(--brand-tint);
		color: var(--brand);
		font-family: var(--font-sans);
		font-weight: 650;
		font-size: 0.88rem;
	}

	.summary-results { display: grid; gap: 8px; margin-top: 12px; }
	.result { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elevated); font-size: 0.9rem; }
	.units-result { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 10px; }
	.units-progress { display: block; grid-column: 1 / -1; width: 100%; height: 0.6rem; margin: 0; border: 0; border-radius: 999px; overflow: hidden; appearance: none; background: var(--brand-tint); }
	.units-progress::-webkit-progress-bar { border-radius: inherit; background: var(--brand-tint); }
	.units-progress::-webkit-progress-value { border-radius: inherit; background: var(--brand); }
	.units-progress::-moz-progress-bar { border-radius: inherit; background: var(--brand); }
	.result-copy { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 12px; text-align: left; }
	.result span { color: var(--muted); }
	.result strong { color: var(--ink); }
	@media (max-width: 480px) { .result { flex-wrap: wrap; } }

	.sub {
		margin-top: 4px;
		max-width: 60ch;
		color: var(--muted);
		font-size: 0.88rem;
	}
</style>
