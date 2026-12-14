<script lang="ts" module>
	import { courseOptions } from '#lib/grades.ts';
	import { UPLB_PROGRAMS } from '#lib/curriculum.ts';

	// Built once: every catalog and checklist course, for the code autocomplete.
	let options: ReturnType<typeof courseOptions> | null = null;
	const getOptions = () => (options ??= courseOptions(Object.values(UPLB_PROGRAMS)));
</script>

<script lang="ts">
	import { app } from '#lib/app.svelte.ts';
	import { addCourse, VALID_GRADES } from '#lib/importers.ts';
	import { calendarAbs } from '#lib/planner.ts';
	import type { SemNo } from '#lib/grades.ts';
	import Icon from './Icon.svelte';

	const nowAbs = calendarAbs();
	const thisAy = Math.floor(nowAbs / 3);
	const years = Array.from({ length: 12 }, (_, i) => thisAy - i);

	let ay = $state(thisAy);
	let sem = $state<SemNo>(((nowAbs % 3) + 1) as SemNo);
	let code = $state('');
	let title = $state('');
	let units = $state(3);
	let grade = $state('');
	let error = $state('');
	let added = $state('');
	let codeInput: HTMLInputElement | undefined = $state();

	const all = getOptions();
	const byCode = new Map(all.map((o) => [o.code, o]));
	const norm = (s: string) => s.toUpperCase().replace(/\s+/g, ' ').trim();

	const known = $derived(byCode.get(norm(code)));
	const sorted = $derived.by(() => {
		const spec = app.specialization ? app.program.specializations?.[app.specialization] : null;
		const mine = new Set([
			...app.programCourses.map((c) => norm(c.code)),
			...(spec?.pools ?? []).flatMap((p) => p.courses).map(norm)
		]);
		return [...all].sort((a, b) => +!mine.has(a.code) - +!mine.has(b.code));
	});

	function onCodeInput() {
		const hit = byCode.get(norm(code));
		if (hit) units = hit.units;
	}

	function submit(e: SubmitEvent) {
		e.preventDefault();
		const c = norm(code);
		if (!c && !grade) {
			error = 'Pick a grade or enter a course code.';
			codeInput?.focus();
			return;
		}
		if (c && !/^[A-Z]{2,8} ?\d{1,3}(\.\d{1,2})?[A-Z]?$/.test(c) && !byCode.has(c)) {
			error = 'Enter a course code like CMSC 12 or MATH 27.';
			return;
		}
		if (typeof units !== 'number' || Number.isNaN(units) || !(units >= 0 && units <= 12)) {
			error = 'Units should be a number from 0 to 12.';
			return;
		}
		error = '';
		const course = known ? { code: c, title: known.title, units, grade } : { code: c, title, units, grade };
		const id = `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
		const next = addCourse(app.s.gradesData, ay, sem, course, id);
		const savedCode = c || next.student_grades[Object.keys(next.student_grades).find((k) => next.student_grades[k].values.some((v) => v.id === id))!]?.values.find((v) => v.id === id)?.course?.course_code || 'Course';
		app.editGrades(next);
		if (!app.s.source) app.s.source = 'manual';
		added = `Saved ${savedCode}${grade ? ` with ${grade}` : ''}.`;
		code = '';
		title = '';
		units = 3;
		grade = '';
		codeInput?.focus();
	}
</script>

<form class="editor" onsubmit={submit} oninput={() => ((error = ""), (added = ""))} novalidate>
	<div class="term">
		<div class="field">
			<label for="ge-ay">Academic year</label>
			<select id="ge-ay" class="select" bind:value={ay}>
				{#each years as y (y)}
					<option value={y}>AY {y}-{String(y + 1).slice(2)}</option>
				{/each}
			</select>
		</div>
		<div class="field">
			<label for="ge-sem">Sem</label>
			<select id="ge-sem" class="select" bind:value={sem}>
				<option value={1}>1st sem</option>
				<option value={2}>2nd sem</option>
				<option value={3}>Midyear</option>
			</select>
		</div>
	</div>
	<div class="course">
		<div class="field code">
			<label for="ge-code">Course code <span class="opt">(optional)</span></label>
			<input id="ge-code"
				bind:this={codeInput}
				class="input"
				bind:value={code}
				oninput={onCodeInput}
				list="course-codes"
				autocomplete="off"
				autocapitalize="characters"
				spellcheck="false"
				placeholder="CMSC 12 or leave blank"
			/>
		</div>
		{#if known}
			<p class="found">{known.title}, {known.units} {known.units === 1 ? 'unit' : 'units'}</p>
		{:else if code.trim()}
			<div class="field title">
				<label for="ge-title">Title</label>
				<input id="ge-title" class="input" bind:value={title} />
			</div>
		{/if}
		<div class="field units">
			<label for="ge-units">Units</label>
			<input id="ge-units" class="input" type="number" min="0" max="12" step="1" bind:value={units} />
		</div>
		<div class="field grade">
			<label for="ge-grade">Grade</label>
			<select id="ge-grade" class="select" bind:value={grade}>
				<option value="">No grade yet</option>
				{#each VALID_GRADES as g (g)}
					<option value={g}>{g}</option>
				{/each}
			</select>
		</div>
		<button class="btn btn-primary add" type="submit"><Icon name="check" />Save course</button>
	</div>
	<datalist id="course-codes">
		{#each sorted as o (o.code)}
			<option value={o.code}>{o.title}</option>
		{/each}
	</datalist>
	<p class="status" class:bad={!!error} role="status">{error || added}</p>
</form>

<style>
	.editor {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.term,
	.course {
		display: grid;
		gap: 10px;
		grid-template-columns: 1fr 1fr;
	}

	.code,
	.title,
	.found,
	.add {
		grid-column: 1 / -1;
	}

	.opt {
		font-weight: 400;
		color: var(--muted);
	}

	.found {
		align-self: center;
		color: var(--muted);
	}

	.status {
		min-height: 1.4em;
		font-size: 0.9rem;
		color: var(--ok);
	}

	.status.bad {
		color: var(--bad);
	}

	@media (min-width: 720px) {
		.term {
			grid-template-columns: 220px 220px;
		}

		.course {
			grid-template-columns: minmax(160px, 210px) 92px minmax(120px, 150px) auto;
			align-items: end;
			justify-content: start;
		}

		.code { grid-column: 1; grid-row: 1; }
		.units { grid-column: 2; grid-row: 1; }
		.grade { grid-column: 3; grid-row: 1; }
		.add { grid-column: 4; grid-row: 1; }
		.found, .title { grid-column: 1 / 4; min-width: 0; overflow-wrap: anywhere; }
	}
</style>
