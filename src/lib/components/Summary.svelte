<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { normalizeCourseCode } from '#lib/curriculum.ts';
	import { calculateGWA, honorFor, lightSems, standingFor } from '#lib/grades.ts';
	import { compute, DEFAULT_PLANNER_OPTIONS, modelFor, planTrack, summary } from '#lib/planner.ts';
	import { amisCourses, gwaOutlook, remainingRequirements, surplusElectives } from '#lib/requirements.ts';
	import Icon from './Icon.svelte';

	const g = $derived(app.gwa);
	// Extra electives stay in the GWA but not in the one for Latin honors.
	const model = $derived(app.program.available && !app.needsProgram ? modelFor(app.program.code, planTrack(app.program, app.grades, app.s.track), app.specialization, app.fixes) : null);
	const passed = $derived(amisCourses(app.grades).filter((r) => r.result === 'passed'));
	const surplus = $derived(model ? surplusElectives(model.courses, passed, app.s.substitutions) : []);
	const need = $derived.by(() => {
		if (!model || !(g.gwa > 0)) return '';
		const left = remainingRequirements(model.courses, passed, { substitutions: app.s.substitutions, overrides: app.s.customCourseStatus }).gwaUnits;
		if (left <= 0) return '';
		const best = gwaOutlook(g.gwa, g.totalUnits, left, 1.75).bestHonor;
		if (!best) return 'No Latin honor is in reach now.';
		const o = gwaOutlook(g.gwa, g.totalUnits, left, best[1]);
		return o.status === 'any-pass' ? `${best[0]} holds if you pass everything left.` : `${best[0]} needs an average of ${o.required!.toFixed(2)} or better from here.`;
	});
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
	const honors = $derived.by(() => {
		if (!surplus.length) return g;
		const skip = new Set(surplus.map((r) => `${r.termId}:${r.code}`));
		return calculateGWA(
			app.courses.filter((c) => !skip.has(`${c.termKey}:${normalizeCourseCode(c.code)}`)),
			app.excluded
		);
	});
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
	<h2 class="gwa">
		{#if g.gwa > 0}GWA <span data-testid="gwa">{g.gwa.toFixed(4)}</span>{:else}<span data-testid="gwa">No grades yet</span>{/if}
		{#if honor && !surplus.length}{@render badge()}{/if}
	</h2>
	{#if surplus.length}
		<p class="honors-line">
			Latin honors GWA <strong data-testid="honors-gwa">{honors.gwa.toFixed(4)}</strong>
			{#if honor}{@render badge()}{/if}
		</p>
		<details class="sub left-out">
			<summary>Leaves out {surplus.length} extra {surplus.length === 1 ? 'elective' : 'electives'}</summary>
			{surplus.map((r) => r.code).join(', ')} count in your GWA but not for honors, which takes only the electives your program requires.
		</details>
	{/if}
	{#if need}<p class="next" data-testid="honors-need">{need} <a href="#whatif">Set a target</a></p>{/if}
	{#if grad}<p class="next" data-testid="grad-line">{grad}. <a href="#planner">See your plan</a></p>{/if}
	<p class="sub">
		{g.passedUnits} units passed{#if g.excludedCount}, {g.excludedUnits} left out{/if}. Unofficial, so check with the OUR.
	</p>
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

	.next {
		margin-top: 4px;
		max-width: 60ch;
		color: var(--ink);
	}

	.sub {
		margin-top: 4px;
		max-width: 60ch;
		color: var(--muted);
		font-size: 0.88rem;
	}
</style>
