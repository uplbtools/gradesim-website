<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { groupCourses } from '#lib/grades.ts';
	import { groupGWA, honorFor, lightSems, scholarFor, scholarHolds, STANDING_MESSAGES, standingFor } from '#lib/rules.ts';
	import { compute, DEFAULT_PLANNER_OPTIONS, summary, unitsText } from '#lib/planner.ts';
	import { amisCourses, gwaOutlook, remainingRequirements } from '#lib/requirements.ts';
	import Icon from './Icon.svelte';

	const g = $derived(app.gwa);
	const u = $derived(app.units);
	const programUnits = $derived(u.academicRequired);
	const hasNonGwaUnits = $derived(u.hk > 0 || u.hkRequired > 0 || u.nstp > 0 || u.nstpRequired > 0);
	const latestSem = $derived.by(() => {
		const holds = scholarHolds(app.courses);
		for (const group of groupCourses(app.courses, 'term')) {
			const result = groupGWA(group.courses, app.excluded);
			if (result.gwa > 0) {
				return {
					label: group.label,
					gwa: result.gwa,
					units: result.totalUnits,
					courses: result.creditedCourses,
					scholar: scholarFor({ ...result, hasHold: holds.has(group.key) })
				};
			}
		}
		return null;
	});
	const model = $derived(app.model);
	const passed = $derived(amisCourses(app.grades).filter((r) => r.result === 'passed'));
	const surplus = $derived(app.surplus);
	const need = $derived.by(() => {
		if (app.needsProgram || !model || !(g.gwa > 0)) return '';
		const left = remainingRequirements(model.courses, passed, { substitutions: app.s.substitutions, overrides: app.s.customCourseStatus }).gwaUnits;
		if (left <= 0) return '';
		const best = gwaOutlook(honors.gwa, honors.totalUnits, left, 1.75).bestHonor;
		if (!best) return 'No Latin honor is in reach now.';
		const o = gwaOutlook(honors.gwa, honors.totalUnits, left, best[1]);
		return o.status === 'any-pass' ? `${best[0]} holds if you pass everything left.` : `${best[0]} needs an average of ${o.required!.toFixed(2)} or better from here.`;
	});
	const needParts = $derived(need.match(/^(.*?)( needs an average of )(\d+\.\d+)( or better from here\.)$/));
	const grad = $derived(
		!app.needsProgram && model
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
</script>

<section class="summary" aria-label="Your GWA">
	<div class="screenshot-summary">
		{#if latestSem}
			<div class="sem-hero" data-testid="latest-sem-gwa">
				<div class="sem-hero-head">
					<span class="sem-hero-kicker">Semester GWA</span>
					<span class="sem-hero-term">{latestSem.label}</span>
				</div>
				<h2 class="gwa">
					<span class="sem-score">{latestSem.gwa.toFixed(4)}</span>
					{#if latestSem.scholar}<span class="scholar-pill">{latestSem.scholar}</span>{/if}
				</h2>
				<p class="sem-meta">{unitsText(latestSem.units)} · {latestSem.courses} {latestSem.courses === 1 ? 'course' : 'courses'}</p>
			</div>
			{#if g.gwa > 0}
				<p class="overall-row">
					<span class="overall-label">Overall GWA</span>
					<strong class="overall-score" data-testid="gwa">{g.gwa.toFixed(4)}</strong>
					{#if honor && !surplus.length}<span class="overall-badge">{@render badge()}</span>{/if}
				</p>
			{/if}
		{:else}
			<h2 class="gwa">
				{#if g.gwa > 0}Overall GWA <span data-testid="gwa">{g.gwa.toFixed(4)}</span>{:else}<span data-testid="gwa">No grades yet</span>{/if}
				{#if honor && !surplus.length}{@render badge()}{/if}
			</h2>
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
		{#if need}<div class="result" data-testid="honors-need"><div class="result-copy"><span>{#if needParts}For {needParts[1]}{:else}Latin honors{/if}</span><strong>{#if needParts}{needParts[3]} average or better{:else}{need}{/if}</strong></div><a class="result-link" href="#whatif">Set a target</a></div>{/if}
		{#if grad}<div class="result" data-testid="grad-line"><div class="result-copy"><span>Graduate</span><strong>{grad.startsWith('Graduate ') ? grad.slice(9) : grad}</strong></div><a class="result-link" href="#planner">See your plan</a></div>{/if}
		<div class="result units-result" data-testid="units-summary">
			<div class="result-copy"><span>Academic units passed</span><strong>{u.academic}{#if programUnits}/{programUnits}{/if}</strong></div>
			{#if g.excludedCount}<span>{g.excludedUnits} left out</span>{/if}
			{#if programUnits}<progress class="units-progress" max={programUnits} value={Math.min(u.academic, programUnits)} aria-label={`Academic units passed toward ${app.program.name}`}>{u.academic} of {programUnits}</progress>{/if}
			{#if hasNonGwaUnits}
				<p class="non-gwa-units" data-testid="non-gwa-units">
					PE / HK {u.hk}{#if u.hkRequired}/{u.hkRequired}{/if} · NSTP {u.nstp}{#if u.nstpRequired}/{u.nstpRequired}{/if} (not in GWA)
				</p>
			{/if}
		</div>
	</div>
	<p class="sub">This estimate is unofficial. Check it with the OUR.</p>
	{#if standing}
		<p class="sub" data-testid="standing">
			{standing.low} of {standing.units} units in {standing.label} got grades below 3.00. {STANDING_MESSAGES[standing.level]}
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

	.sem-hero {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.sem-hero-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 4px 12px;
	}

	.sem-hero-kicker {
		font-size: 0.85rem;
		font-weight: 700;
		color: var(--brand);
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}

	.sem-hero-term {
		font-size: 0.88rem;
		color: var(--muted);
	}

	.scholar-pill {
		display: inline-flex;
		align-items: center;
		padding: 3px 10px;
		border-radius: var(--radius-pill);
		background: var(--brand-tint-strong);
		color: var(--brand);
		font-family: var(--font-sans);
		font-weight: 700;
		font-size: 0.88rem;
	}

	.sem-meta {
		font-size: 0.88rem;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}

	.overall-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 12px;
		margin: 14px 0 0;
		padding: 12px 0 0;
		border-top: 1px solid var(--border);
		font-variant-numeric: tabular-nums;
	}

	.overall-label {
		color: var(--muted);
		font-size: 0.9rem;
		font-weight: 600;
	}

	.overall-score {
		color: var(--ink);
		font-family: var(--font-display);
		font-weight: 700;
		font-size: 1.15rem;
	}

	.overall-badge {
		margin-left: auto;
	}

	.result-link {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 4px;
		white-space: nowrap;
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
	.non-gwa-units { grid-column: 1 / -1; margin: 0; font-size: 0.82rem; color: var(--muted); font-variant-numeric: tabular-nums; }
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
