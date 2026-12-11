<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { UPLB_CATALOG } from '#lib/catalog.ts';
	import { detectTrack, getProgramDataQuality, isNonGwaCourseCode, specializationLabel } from '#lib/curriculum.ts';
	import { HONORS, honorFor } from '#lib/grades.ts';
	import { modelFor, planTrack, unitsText } from '#lib/planner.ts';
	import { amisCourses, gwaOutlook, remainingRequirements } from '#lib/requirements.ts';
	import Icon from './Icon.svelte';
	import Notice from './Notice.svelte';

	// Counts come from requirements.ts, the same code the planner uses, so both show the same units left.
	const rows = $derived(amisCourses(app.grades));
	const detected = $derived(detectTrack(app.program, rows));
	const track = $derived(planTrack(app.program, app.grades, app.s.track));
	const quality = $derived(getProgramDataQuality(app.program.code));
	const left = $derived.by(() => {
		const model = app.program.available ? modelFor(app.program.code, track, app.specialization, app.fixes) : null;
		if (!model) return null;
		return remainingRequirements(
			model.courses,
			rows.filter((r) => r.result === 'passed'),
			{ substitutions: app.s.substitutions, overrides: app.s.customCourseStatus }
		);
	});
	const tracks = $derived(app.program.tracks ? Object.entries(app.program.tracks) : []);
	const specs = $derived(app.program.specializations ? Object.entries(app.program.specializations) : []);
	const specLabel = $derived(specializationLabel(app.program));
	const spec = $derived(app.specialization ? app.program.specializations![app.specialization] : null);
	// Courses a specialization adds outright (BS MST) show as one take-all list.
	const specRows = $derived.by(() => {
		const base = new Set(app.program.majorCourses.map((c) => c.code));
		return new Map([...(spec?.courses ?? []), ...(spec?.majorCourses ?? []).filter((c) => !base.has(c.code))].map((c) => [c.code, c]));
	});
	const pools = $derived([
		...(spec?.pools ?? []),
		...(specRows.size ? [{ name: `Courses for this ${specLabel.toLowerCase()}`, slots: [...specRows.keys()], courses: [...specRows.keys()] }] : [])
	]);
	const passedCodes = $derived(new Set(rows.filter((r) => r.result === 'passed').map((r) => r.code)));
	const g = $derived(app.honorsGwa);

	// Start on the best honor still in reach, or cum laude.
	let picked = $state<string | null>(null);
	let custom = $state('');
	const startHonor = $derived(left ? gwaOutlook(g.gwa, g.totalUnits, left.gwaUnits, 1.75).bestHonor : null);
	const choice = $derived(picked ?? String(startHonor ? startHonor[1] : 1.75));
	const target = $derived(choice === 'custom' ? parseFloat(custom) : parseFloat(choice));
	const validTarget = $derived(target >= 1 && target <= 5);
	const targetName = $derived(HONORS.find((h) => h.max === target)?.name ?? `A GWA of ${validTarget ? target.toFixed(2) : '?'}`);

	// The newest failed course not passed since, for the planner link.
	const openFailure = $derived.by(() => {
		const passed = new Set(rows.filter((r) => r.result === 'passed').map((r) => r.code));
		const failed = rows.filter((r) => r.result === 'failed' && !passed.has(r.code));
		return failed.length ? failed[failed.length - 1].code : null;
	});

	const answer = $derived.by(() => {
		if (!left || !validTarget) return null;
		const o = gwaOutlook(g.gwa, g.totalUnits, left.gwaUnits, target);
		if (o.status === 'out-of-reach') {
			const best = o.bestHonor && gwaOutlook(g.gwa, g.totalUnits, left.gwaUnits, o.bestHonor[1]);
			const rest = best
				? `${o.bestHonor![0]} is still possible ${best.status === 'any-pass' ? 'if you pass everything' : `with an average of ${best.required!.toFixed(2)} or better`}.`
				: 'No Latin honor is in reach now, but every grade better than your GWA still raises it.';
			return {
				label: 'Best GWA still possible',
				value: o.ceiling.toFixed(2),
				note: 'with 1.00 in every course left',
				tone: 'bad',
				text: `${targetName} is out of reach. ${rest}`,
				failure: openFailure
			} as const;
		}
		if (o.status === 'any-pass') {
			const name = targetName.toLowerCase();
			return {
				label: 'Average you need',
				value: '3.00',
				note: 'any passing grade',
				tone: 'ok',
				text: g.gwa > 0 && g.gwa <= target ? `You're at ${name} now. Pass every course left and you keep it.` : `Pass every course left and you reach ${name}.`,
				failure: null
			} as const;
		}
		const r = o.required!;
		const how = r <= 1.25 ? 'excellent grades' : r <= 1.75 ? 'very good grades' : r <= 2.5 ? 'good grades' : 'grades a little better than passing';
		return {
			label: 'Average you need',
			value: r.toFixed(2),
			note: `on your ${unitsText(left.gwaUnits)} left`,
			tone: r <= 1.75 ? 'warn' : 'ok',
			text: `${targetName} is in reach with ${how}.`,
			failure: null
		} as const;
	});

	const tryRows = $derived(left ? left.left.filter((c) => !isNonGwaCourseCode(c.code) && Number(c.units) > 0) : []);
	let tried = $state<Record<string, string>>({});
	const tryGrades = ['1.00', '1.25', '1.50', '1.75', '2.00', '2.25', '2.50', '2.75', '3.00', '5.00'];
	const projected = $derived.by(() => {
		let sum = g.gwa * g.totalUnits;
		let units = g.totalUnits;
		let n = 0;
		for (const c of tryRows) {
			const v = parseFloat(tried[c.code]);
			if (!v) continue;
			sum += v * Number(c.units);
			units += Number(c.units);
			n++;
		}
		return n ? { gwa: sum / units, n, honor: honorFor(sum / units, units) } : null;
	});

	function seeCost(code: string) {
		app.whatif = { code, mode: 'fail' };
		location.hash = 'planner';
	}
</script>

<div class="whatif">
	{#if !quality.confident}
		<Notice tone="warn"><strong>Treat these numbers as a rough guide.</strong> {quality.reasons.join(' ')}</Notice>
	{/if}

	<section class="card" aria-labelledby="target-title">
		<h2 id="target-title" class="h">What GWA are you aiming for?</h2>
		{#if g.gwa > 0}<p class="muted small now">Your GWA{app.surplus.length ? ' for Latin honors' : ''} is {g.gwa.toFixed(4)} now.</p>{/if}
		<div class="targets" role="radiogroup" aria-labelledby="target-title">
			{#each HONORS as h (h.key)}
				<label class="target" class:on={choice === String(h.max)}>
					<input type="radio" name="target" value={String(h.max)} checked={choice === String(h.max)} onchange={() => (picked = String(h.max))} />
					<span class="tname">{h.name}</span>
					<span class="tmax">GWA {h.max.toFixed(2)} or better</span>
				</label>
			{/each}
			<label class="target" class:on={choice === 'custom'}>
				<input type="radio" name="target" value="custom" checked={choice === 'custom'} onchange={() => (picked = 'custom')} />
				<span class="tname">Your own target</span>
				<input
					class="input custom"
					type="number"
					min="1"
					max="5"
					step="0.01"
					placeholder="1.50"
					aria-label="Custom target GWA"
					bind:value={custom}
					onfocus={() => (picked = 'custom')}
				/>
			</label>
		</div>
	</section>

	<section class="card result" aria-live="polite" aria-labelledby="result-title">
		<h2 id="result-title" class="h">What you need</h2>
		{#if !left}
			<Notice tone="info">GradeSim doesn't have the {app.program.name} checklist yet, so it can't count your remaining units. Your GWA on the Grades tab still works.</Notice>
		{:else if !validTarget}
			<p class="muted">Enter a target GWA from 1.00 to 5.00.</p>
		{:else if answer}
			<div class="big">
				<span class="label">{answer.label}</span>
				<span class="value" data-testid="required">{answer.value}</span>
				<span class="muted small">{answer.note}</span>
			<Notice tone={answer.tone}>
				{answer.text}
				{#snippet action()}
					{#if answer.failure}
						{@const code = answer.failure}
						<button class="textbtn" type="button" aria-label="See what failing {code} costs in the planner" onclick={() => seeCost(code)}>See what this costs</button>
					{/if}
				{/snippet}
			</Notice>
			</div>
			{#if tryRows.length}
				<details class="track try">
					<summary><Icon name="chevron" size={16} />Try grades on what's left</summary>
					{#if projected}
						<p class="tried" data-testid="projected">
							Your GWA would be <strong>{projected.gwa.toFixed(4)}</strong>{projected.honor ? `, ${projected.honor.name.toLowerCase()}` : ', no Latin honor'}.
							<span class="muted small">{projected.n} of {tryRows.length} courses have a grade.</span>
						</p>
					{:else}
						<p class="muted small">Pick a grade for any course and see your GWA.</p>
					{/if}
					<ul class="trylist">
						{#each tryRows as c (c.code)}
							<li>
								<label for="try-{c.code}"><strong>{c.code}</strong> <span class="muted small">{unitsText(Number(c.units))}</span></label>
								<select id="try-{c.code}" class="select" bind:value={tried[c.code]}>
									<option value="">No grade</option>
									{#each tryGrades as v (v)}<option value={v}>{v}</option>{/each}
								</select>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		{/if}
	</section>

	{#if left && (tracks.length || specs.length)}
		<section class="card" aria-label="Track and specialization">
			{#if tracks.length}
				<details class="track">
					<summary><Icon name="chevron" size={16} />{app.program.tracks![(detected ?? track)!].name}{detected ? '' : ' (assumed)'}</summary>
					{#if detected}
						<p class="muted small">Your grades show this track.</p>
					{:else}
						<div class="tracks" role="radiogroup" aria-label="Track">
							{#each tracks as [key, t] (key)}
								<label class="check">
									<input type="radio" name="track" value={key} checked={track === key} onchange={() => (app.s.track = key)} />
									<span><strong>{t.name}</strong> <span class="muted">{t.code}, {t.freeElectiveUnits} free elective units</span></span>
								</label>
							{/each}
						</div>
					{/if}
				</details>
			{/if}

			{#if specs.length}
				<details class="track" open>
					<summary><Icon name="chevron" size={16} />{specLabel}</summary>
					<label class="field">
						{specLabel}
						<select class="select" value={app.specialization ?? ''} onchange={(e) => app.setSpecialization(e.currentTarget.value)}>
							<option value="">Not chosen yet</option>
							{#each specs as [key, s] (key)}
								<option value={key}>{s.name}</option>
							{/each}
						</select>
					</label>
					{#if app.specializationAuto}<p class="muted small">Detected from your grades.</p>{/if}
					{#if app.program.specializationWhen}<p class="muted small">{app.program.specializationWhen}</p>{/if}
					{#if spec}
						{#each pools as pool (pool.name)}
							<h3 class="pool">{pool.name}</h3>
							<p class="muted small">
								{pool.courses.length > pool.slots.length ? `Take ${pool.slots.length} of these ${pool.courses.length}.` : `Take all ${pool.courses.length}.`}
							</p>
							<dl>
								{#each pool.courses as code (code)}
									{@const entry = UPLB_CATALOG[code] ?? specRows.get(code)}
									<div>
										<dt>{code} <span class="muted">{entry?.title?.replace(/\.$/, '') ?? ''}</span></dt>
										<dd>{passedCodes.has(code) ? 'Passed' : `${entry?.units ?? 3} units`}</dd>
									</div>
								{/each}
							</dl>
						{/each}
						{#if spec.note}<p class="muted small">{spec.note}</p>{/if}
						<p class="muted small">From the {spec.source}.</p>
					{:else}
						<p class="muted small">Pick yours to see its courses. They fill the matching slots in your checklist.</p>
					{/if}
				</details>
			{/if}
		</section>
	{/if}
</div>

<style>
	.whatif {
		display: grid;
		gap: 28px;
	}

	.whatif > .card {
		padding: 0;
		border: 0;
		background: none;
		box-shadow: none;
	}

	.h {
		font-size: 1.1rem;
		margin-bottom: 10px;
	}

	.now {
		margin: -6px 0 10px;
	}

	.targets {
		display: grid;
		gap: 8px;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
	}

	.target {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 14px;
		border: 1px solid var(--border-input);
		border-radius: var(--radius-md);
		background: var(--bg-card);
		cursor: pointer;
	}

	.target.on {
		border-color: var(--brand);
		box-shadow: 0 0 0 1px var(--brand);
		background: var(--brand-tint);
	}

	.target > input[type='radio'] {
		position: absolute;
		opacity: 0;
		inset: 0;
		margin: 0;
		cursor: pointer;
	}

	.target:has(input[type='radio']:focus-visible) {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}

	.tname {
		font-weight: 700;
		color: var(--ink);
	}

	.tmax {
		font-size: 0.82rem;
		color: var(--muted);
	}

	.custom {
		position: relative;
		z-index: 1;
		margin-top: 4px;
		min-height: 38px;
	}

	.big {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin-bottom: 12px;
		padding: 12px 14px;
		border-radius: var(--radius-sm);
		background: var(--brand-tint);
	}

	.big :global(.notice) {
		margin-top: 10px;
		padding: 10px 0 0;
		border: 0;
		border-top: 1px solid var(--border);
		border-radius: 0;
		background: none;
	}

	.big .label {
		font-size: 0.8125rem;
		font-weight: 600;
		color: var(--muted);
	}

	.big .value {
		font-family: var(--font-display);
		font-size: 2rem;
		font-weight: 700;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	dl {
		margin: 14px 0 10px;
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 10px;
	}

	dt {
		font-size: 0.8125rem;
		color: var(--muted);
		font-weight: 600;
	}

	dd {
		margin: 0;
		font-weight: 700;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	.small {
		font-size: 0.82rem;
	}

	.track + .track {
		margin-top: 16px;
	}

	.track summary {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		cursor: pointer;
		list-style: none;
		font-weight: 650;
		color: var(--ink);
	}

	.track summary::-webkit-details-marker {
		display: none;
	}

	.track summary > :global(.icon) {
		color: var(--muted);
		transform: rotate(-90deg);
		transition: transform var(--transition-fast);
	}

	.track[open] summary > :global(.icon) {
		transform: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.track summary > :global(.icon) {
			transition: none;
		}
	}

	.try {
		margin-top: 4px;
	}

	.tried {
		margin: 4px 0 10px;
	}

	.trylist {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 6px;
	}

	.trylist li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.trylist .select {
		width: 8.5em;
	}

	.pool {
		font-size: 0.95rem;
		margin: 14px 0 2px;
	}

	.tracks {
		display: flex;
		flex-direction: column;
		margin-top: 8px;
	}

	@media (max-width: 719px) {
		.targets {
			grid-template-columns: minmax(0, 1fr);
		}

		.tname {
			font-size: 0.92rem;
		}

		.target {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
			gap: 8px;
			min-height: 48px;
			padding: 6px 12px;
		}

		.tname,
		.tmax {
			white-space: nowrap;
		}

		.tmax {
			font-size: 0.8125rem;
		}

		.custom {
			width: 6.5em;
			margin-top: 0;
		}
	}

	@media (min-width: 900px) {
		.whatif {
			column-gap: 48px;
			grid-template-columns: 1fr 1fr;
			align-items: start;
		}

		.whatif > :global(.notice),
		.whatif > section:first-of-type {
			grid-column: 1 / -1;
		}
	}
</style>
