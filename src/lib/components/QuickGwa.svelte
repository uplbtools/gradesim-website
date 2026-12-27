<script lang="ts" module>
	import { courseOptions } from '#lib/grades.ts';
	import { UPLB_PROGRAMS } from '#lib/curriculum.ts';

	let options: ReturnType<typeof courseOptions> | null = null;
	const getOptions = () => (options ??= courseOptions(Object.values(UPLB_PROGRAMS)));
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { app, emptySemester } from '#lib/app.svelte.ts';
	import { isPrefixExcluded, manualTermKey, termNameOfAbs, type Course } from '#lib/grades.ts';
	import { groupGWA, scholarHolds, scholarStatus, simpleStanding } from '#lib/rules.ts';
	import { addCourse, VALID_GRADES } from '#lib/importers.ts';
	import { calendarAbs, unitsText } from '#lib/planner.ts';
	
	import Icon from './Icon.svelte';
	import SimpleGwaCard from './SimpleGwaCard.svelte';

	interface Row {
		id: number;
		code: string;
		units: number | string | null;
		grade: string;
	}

	const all = getOptions();
	const byCode = new Map(all.map((o) => [o.code, o]));
	const norm = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim();
	const editedUnits = new SvelteSet<number>();

	function parseUnits(raw: Row['units']): { valid: boolean; value: number } {
		if (raw === null || raw === undefined) return { valid: true, value: 3 };
		if (typeof raw === 'number') {
			return Number.isFinite(raw) && raw >= 0 && raw <= 12 ? { valid: true, value: raw } : { valid: false, value: 0 };
		}
		const trimmed = raw.trim();
		if (trimmed === '') return { valid: true, value: 3 };
		if (!/^\d+(\.\d+)?$/.test(trimmed)) return { valid: false, value: 0 };
		const n = Number(trimmed);
		return Number.isFinite(n) && n >= 0 && n <= 12 ? { valid: true, value: n } : { valid: false, value: 0 };
	}

	const sorted = $derived.by(() => {
		const spec = app.specialization ? app.program.specializations?.[app.specialization] : null;
		const mine = new Set([
			...app.programCourses.map((c) => norm(c.code)),
			...(spec?.pools ?? []).flatMap((p) => p.courses).map(norm)
		]);
		return [...all].sort((a, b) => +!mine.has(a.code) - +!mine.has(b.code));
	});

	let {
		saved = $bindable(''),
		onSaved
	}: {
		saved?: string;
		onSaved?: (msg: string) => void;
	} = $props();

	const draft = $derived(app.s.semesterDraft);
	const effectiveUnits = (raw: Row['units']) => (draft.hideUnits ? 3 : parseUnits(raw).value);
	const years = Array.from({ length: 16 }, (_, i) => Math.floor(calendarAbs() / 3) + 1 - i);
	const courses = $derived(draft.rows.map((r): Course => ({ id: String(r.id), code: norm(r.code), title: '', units: effectiveUnits(r.units), grade: r.grade, termKey: 'draft', termLabel: '', ay: '' })));
	const stats = $derived(groupGWA(courses));
	let receipt: HTMLParagraphElement | undefined = $state();
	let removed = $state<{ row: Row; index: number } | null>(null);

	const scholar = $derived(scholarStatus({ ...stats, hasHold: scholarHolds(courses).size > 0 }));
	const standing = $derived(scholar?.label ?? null);
	const cardStanding = $derived(
		standing ??
			simpleStanding('sem', stats.gwa, {
				units: stats.totalUnits,
				hasFailOrInc: stats.hasFailOrInc,
				hasHold: scholarHolds(courses).size > 0
			}).label
	);

	const filledCount = $derived(draft.rows.filter((r) => r.code.trim() || r.grade).length);
	const invalidUnits = $derived(!draft.hideUnits && draft.rows.some((r) => (r.code.trim() || r.grade) && !parseUnits(r.units).valid));
	const targetTermLabel = $derived(termNameOfAbs(draft.ay * 3 + draft.sem - 1));
	const existingTermCount = $derived(app.s.gradesData?.student_grades?.[manualTermKey(draft.ay, draft.sem)]?.values.length ?? 0);
	let saving = $state(false);

	function onCodeInput(row: Row) {
		if (editedUnits.has(row.id)) return;
		const hit = byCode.get(norm(row.code));
		if (hit) row.units = hit.units;
	}

	async function addRow() {
		const id = Math.max(0, ...draft.rows.map((r) => r.id)) + 1;
		draft.rows.push({ id, code: '', units: 3, grade: '' });
		await tick();
		document.getElementById(`qg-grade-${id}`)?.focus();
	}

	function removeRow(id: number) {
		const index = draft.rows.findIndex((r) => r.id === id);
		removed = { row: { ...draft.rows[index] }, index };
		draft.rows = draft.rows.filter((r) => r.id !== id);
	}

	function undoRemove() {
		if (!removed) return;
		draft.rows.splice(removed.index, 0, removed.row);
		removed = null;
	}

	function reset() {
		draft.rows = emptySemester().rows;
		editedUnits.clear();
		removed = null;
	}

	async function saveToGrades() {
		if (saving) return;
		const active = draft.rows.filter((r) => r.code.trim() || r.grade);
		if (!active.length || invalidUnits) return;
		saving = true;
		try {
			const { ay, sem } = draft;
			let next = app.s.gradesData;
			active.forEach((r, idx) => {
				const c = norm(r.code);
				const hit = c ? byCode.get(c) : undefined;
				const units = effectiveUnits(r.units);
				const id = `q-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
				next = addCourse(next, ay, sem, { code: c, title: hit?.title ?? '', units, grade: r.grade }, id);
			});
			if (next) {
				app.editGrades(next);
				if (!app.s.source) app.s.source = 'manual';
				const msg = `Saved ${active.length} ${active.length === 1 ? 'course' : 'courses'} to ${termNameOfAbs(ay * 3 + sem - 1)}.`;
				saved = msg;
				onSaved?.(msg);
				reset();
				await tick();
				receipt?.focus({ preventScroll: true });
				receipt?.scrollIntoView({ block: 'nearest' });
			}
		} finally {
			saving = false;
		}
	}
</script>

<div class="quick-wrap">
<section class="card calc" aria-labelledby="quick-gwa-title">
	<div class="result-bar">
		<div class="gwa-block">
			<h2 id="quick-gwa-title" class="label">Semester GWA</h2>
			<p class="score" class:empty={!(stats.gwa > 0)} data-testid="quick-gwa">{stats.gwa > 0 ? stats.gwa.toFixed(4) : '?.????'}</p>
		</div>
		{#if standing || stats.totalUnits > 0}
			<div class="meta">
				{#if standing}
					<span class="pill good" data-testid="quick-standing">{standing}</span>
				{/if}
				{#if stats.totalUnits > 0}
					<p class="counts">
						{unitsText(stats.totalUnits)}, {stats.creditedCourses} {stats.creditedCourses === 1 ? 'course' : 'courses'}
					</p>
				{/if}
			</div>
		{/if}
	</div>

	{#if saved}<p class="receipt" role="status" tabindex="-1" bind:this={receipt}>{saved}</p>{/if}
	<div class="cols" class:with-codes={draft.showCodes} class:hide-units={draft.hideUnits} aria-hidden="true">
		<span>Grade</span>
		{#if !draft.hideUnits}<span>Units</span>{/if}
		{#if draft.showCodes}<span>Course <small>(optional)</small></span>{/if}
		<span></span>
	</div>

	<ul class="rows">
		{#each draft.rows as row, i (row.id)}
			{@const excluded = !!norm(row.code) && isPrefixExcluded(norm(row.code))}
			{@const unitsOk = parseUnits(row.units).valid}
			<li class="row" class:excluded class:with-codes={draft.showCodes} class:hide-units={draft.hideUnits}>
				<div class="cell-grade">
					<label class="visually-hidden" for="qg-grade-{row.id}">Course {i + 1} grade</label>
					<select id="qg-grade-{row.id}" class="select" bind:value={row.grade}>
						<option value="">Grade</option>
						{#each VALID_GRADES as g (g)}
							<option value={g}>{g}</option>
						{/each}
					</select>
				</div>
				{#if !draft.hideUnits}
				<div class="cell-units">
					<label class="visually-hidden" for="qg-units-{row.id}">Course {i + 1} units</label>
					<input
						id="qg-units-{row.id}"
						class="input"
						type="text"
						inputmode="decimal"
						placeholder="3"
						bind:value={row.units}
						oninput={() => editedUnits.add(row.id)}
						aria-invalid={!unitsOk}
						aria-describedby={!unitsOk ? `units-error-${row.id}` : undefined}
					/>
					{#if !unitsOk}<small id="units-error-{row.id}" role="status">Use 0 to 12 units.</small>{/if}
				</div>
				{/if}
				{#if draft.showCodes}
				<div class="cell-code">
					<label class="visually-hidden" for="qg-code-{row.id}">Course {i + 1} code (optional)</label>
					<input
						id="qg-code-{row.id}"
						class="input"
						type="text"
						bind:value={row.code}
						oninput={() => onCodeInput(row)}
						list="quick-course-codes"
						autocomplete="off"
						autocapitalize="characters"
						spellcheck="false"
						placeholder="Course {i + 1}"
					/>
					{#if excluded}
						<span class="excl-tag">Not in GWA</span>
					{/if}
				</div>
				{/if}
				<button
					class="iconbtn"
					type="button"
					aria-label="Remove Course {i + 1}"
					onclick={() => removeRow(row.id)}
				>
					<Icon name="x" size={16} />
				</button>
			</li>
		{/each}
	</ul>

	{#if draft.showCodes}
		<datalist id="quick-course-codes">
			{#each sorted as o (o.code)}
				<option value={o.code}>{o.title}</option>
			{/each}
		</datalist>
	{/if}

	<div class="toggles">
		<button class="textbtn toggle-codes" type="button" onclick={() => (draft.showCodes = !draft.showCodes)} aria-expanded={draft.showCodes}>
			{draft.showCodes ? 'Hide course codes' : 'Add course codes'}
		</button>
		<button class="textbtn toggle-units" type="button" onclick={() => (draft.hideUnits = !draft.hideUnits)} aria-pressed={!!draft.hideUnits}>
			{draft.hideUnits ? 'Edit units' : 'Hide units (all 3)'}
		</button>
	</div>

	{#if removed}<p role="status">Course removed. <button class="textbtn" type="button" onclick={undoRemove}>Undo</button></p>{/if}
	<div class="term-fields">
		<label for="semester-year">Academic year</label><select id="semester-year" class="select" bind:value={draft.ay}>{#each [...new Set([draft.ay, ...years])].sort((a,b) => b-a) as year (year)}<option value={year}>{year}–{String(year + 1).slice(2)}</option>{/each}</select>
		<label for="semester-term">Semester</label><select id="semester-term" class="select" bind:value={draft.sem}><option value={1}>1st sem</option><option value={2}>2nd sem</option><option value={3}>Midyear</option></select>
	</div>
	{#if existingTermCount > 0}
		<p class="counts">
			{targetTermLabel} already has {existingTermCount} saved {existingTermCount === 1 ? 'course' : 'courses'}. Saving adds these rows to it.
		</p>
	{/if}

	<div class="actions">
		<button class="btn btn-secondary" type="button" onclick={addRow}>
			<Icon name="plus" size={16} />Add course
		</button>
		<button class="btn btn-primary" type="button" disabled={!filledCount || invalidUnits || saving} onclick={saveToGrades}>
			<Icon name="check" size={16} />Save semester
		</button>
		{#if filledCount > 0}
			<button class="textbtn reset" type="button" onclick={reset}>Clear</button>
		{/if}
	</div>
</section>
{#if !(app.gwa.gwa > 0)}
	<div class="quick-card">
		<SimpleGwaCard
			override={{
				gwa: stats.gwa,
				termLabel: targetTermLabel,
				standing: stats.gwa > 0 ? cardStanding : 'Semester GWA',
				units: stats.totalUnits,
				courses: stats.creditedCourses
			}}
		/>
	</div>
{/if}
</div>

<style>
	.quick-wrap { display: grid; gap: 16px; }
	@media (min-width: 900px) { .quick-wrap:has(.quick-card) { grid-template-columns: minmax(0, 1fr) minmax(300px, 1fr); align-items: start; } }
	.term-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 12px; }
	.term-fields label:nth-of-type(2) { grid-column: 2; grid-row: 1; }
	.term-fields label { font-size: 0.88rem; font-weight: 600; color: var(--ink); }
	.score.empty { color: var(--muted); }
	.receipt { color: var(--ok); }
	.toggles { display: flex; flex-wrap: wrap; gap: 4px 16px; align-items: center; }
	.toggle-codes, .toggle-units { padding-inline: 0; }

	.calc {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.result-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 16px;
		padding-bottom: 12px;
		border-bottom: 1px solid var(--border);
	}

	.gwa-block {
		display: flex;
		align-items: baseline;
		gap: 12px;
	}

	.label {
		font-size: 0.9rem;
		font-weight: 700;
		color: var(--ink);
	}

	.score {
		font-family: var(--font-display);
		font-size: clamp(1.75rem, 1.3rem + 1.8vw, 2.25rem);
		font-weight: 800;
		line-height: 1.1;
		color: var(--ink);
		font-variant-numeric: tabular-nums;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}

	.pill {
		padding: 4px 12px;
		border-radius: var(--radius-pill);
		font-size: 0.82rem;
		font-weight: 700;
	}

	.pill.good {
		border: 1px solid var(--ok-line);
		background: var(--ok-tint);
		color: var(--ok);
	}

	.counts {
		font-size: 0.85rem;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}

	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px;
		gap: 8px;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--body);
	}

	.cols.with-codes,
	.row.with-codes {
		grid-template-columns: 104px 68px minmax(0, 1fr) 44px;
	}

	.cols.hide-units,
	.row.hide-units {
		grid-template-columns: minmax(0, 1fr) 44px;
	}

	.cols.with-codes.hide-units,
	.row.with-codes.hide-units {
		grid-template-columns: 104px minmax(0, 1fr) 44px;
	}

	.cols small {
		font-weight: 400;
	}

	.rows {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px;
		gap: 8px;
		align-items: start;
	}

	.row.excluded .input,
	.row.excluded .select {
		opacity: 0.65;
	}

	.cell-code {
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.excl-tag {
		font-size: 0.75rem;
		color: var(--muted);
	}

	.cell-units .input {
		text-align: center;
		padding-inline: 8px;
	}

	.cell-grade .select {
		padding-left: 8px;
		padding-right: 28px;
	}

	.iconbtn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 44px;
		height: 44px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-card);
		color: var(--muted);
		cursor: pointer;
	}

	.iconbtn:hover {
		color: var(--ink);
		border-color: var(--border-input);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		padding-top: 4px;
	}

	.reset {
		margin-left: auto;
		font-size: 0.88rem;
		color: var(--muted);
	}

	@media (max-width: 400px) {
		.cols,
		.row {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 44px;
			gap: 8px;
		}

		.cols.with-codes,
		.row.with-codes {
			grid-template-columns: 86px 52px minmax(0, 1fr) 44px;
		}

		.cols.hide-units,
		.row.hide-units {
			grid-template-columns: minmax(0, 1fr) 44px;
		}

		.cols.with-codes.hide-units,
		.row.with-codes.hide-units {
			grid-template-columns: 86px minmax(0, 1fr) 44px;
		}

		.iconbtn {
			width: 44px;
		}
	}
</style>
