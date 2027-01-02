<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { app, download } from '#lib/app.svelte.ts';
	import { formatGrade, groupGWA, substituteOptions, termKeyToAbs, termNameOfAbs } from '#lib/grades.ts';
	import { parseImport } from '#lib/importers.ts';
	import { packLink } from '#lib/link.ts';
	import { UPLB_CATALOG } from '#lib/catalog.ts';
	import { DEFAULT_PROGRAM, getProgramDataQuality, isNonGwaCourseCode, KNOWN_GE_CODES, programsByCollege, specializationLabel, UPLB_PROGRAMS } from '#lib/curriculum.ts';
	import {
		absLabel,
		amisTerm,
		buildColumns,
		cardFacts,
		columnFacts,
		compareMajors,
		compute,
		DEFAULT_PLANNER_OPTIONS,
		exportModel,
		makePlanFile,
		markConflict,
		modelFor,
		offeringLabel,
		midyearHint,
		optionEffect,
		planTrack,
		restricted,
		roomTbaLink,
		semOfAbs,
		shiftEstimate,
		STATUS,
		summary,
		termsLate,
		termsText,
		unitsText,
		today,
		whatIfMessage,
		type Card,
		type Column,
		type PlannerInput,
	} from '#lib/planner.ts';
	import { fixIssue, fixText, type ChecklistFix } from '#lib/fix.ts';
	import { amisCourses, unlistedCourses } from '#lib/requirements.ts';
	import { offeredIn, preGroups, STANDING_FRACTION, type PlanCourse } from '#lib/scheduler.ts';
	import { buildPlannerSheets, writeXlsx } from '#lib/xlsx.ts';
	import CourseCheck from './CourseCheck.svelte';
	import FixForm from './FixForm.svelte';
	import Icon, { type IconName } from './Icon.svelte';
	import Notice from './Notice.svelte';
	import PlanMap from './PlanMap.svelte';
	import StatusLabel from './StatusLabel.svelte';
	import './planner.css';

	let {
		embedded = false,
		onRoomTba
	}: {
		embedded?: boolean;
		onRoomTba?: (payload: { term: number; codes: string[]; program: string }) => void;
	} = $props();
	const model = $derived(modelFor(app.s.selectedProgram, planTrack(app.program, app.grades, app.s.track), app.specialization, app.fixes));
	const specLabel = $derived(specializationLabel(app.program));
	const quality = $derived(getProgramDataQuality(app.s.selectedProgram));
	const options = $derived(app.s.plannerOptions ?? DEFAULT_PLANNER_OPTIONS);
	const input = $derived<PlannerInput>({
		gradesData: app.grades,
		substitutions: app.s.substitutions,
		customCourseStatus: app.s.customCourseStatus,
		plannerPins: app.s.plannerPins,
		plannerPetitions: app.s.plannerPetitions,
		plannerOptions: options,
		whatif: app.whatif,
		startAbs: app.shared ?? undefined
	});
	const view = $derived(model ? compute(model, input) : null);
	const layout = $derived(view ? buildColumns(view) : null);
	const sum = $derived(view ? summary(view) : null);
	const midHint = $derived(view ? midyearHint(view) : '');
	let selected = $state<string | null>(null);
	let status = $state('');
	let notice = $state<{ text: string; bad: boolean } | null>(null);
	let menu: HTMLDetailsElement | undefined = $state();
	let planInput: HTMLInputElement | undefined = $state();
	let sheetEl: HTMLDivElement | undefined = $state();
	// The course whose fix form is open, 'add' for a missing course, or 'check' for the course check.
	let fixing = $state<string | null>(null);
	let acted = $state<string | null>(null);
	// The program whose course check this browser already sent.
	const CHECK_KEY = 'gradesim:courseCheck';
	let checked = $state('');

	// The map needs a wide screen, so phones and narrow windows keep the sheet.
	const VIEW_KEY = 'gradesim:planView';
	let wide = $state(false);
	let mode = $state<'map' | 'compact' | 'sheet'>('map');
	onMount(() => {
		try {
			const saved = localStorage.getItem(VIEW_KEY);
			if (saved === 'sheet' || saved === 'compact') mode = saved;
			checked = localStorage.getItem(CHECK_KEY) ?? '';
		} catch {
			/* storage blocked */
		}
		const mq = window.matchMedia('(min-width: 1100px)');
		wide = mq.matches;
		const onChange = () => (wide = mq.matches);
		mq.addEventListener('change', onChange);
		return () => mq.removeEventListener('change', onChange);
	});
	function setMode(next: typeof mode) {
		mode = next;
		try {
			localStorage.setItem(VIEW_KEY, next);
		} catch {
			/* storage blocked */
		}
	}

	function saveFix(fix: ChecklistFix) {
		app.setFix(fix);
		fixing = null;
		if (fix.kind === 'remove') selected = null;
		status = `${fix.code} ${fixText(fix)}. Your plan now uses this.`;
	}

	async function sendFixes() {
		const program = app.program.code;
		const fixes = app.fixes.filter((f) => !f.sent);
		let ok = false;
		try {
			const res = await fetch('/api/fix/', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ program, fixes }) });
			ok = res.ok;
		} catch {
			/* offline or no function: fall back to GitHub */
		}
		if (ok) {
			app.setFixes(app.fixes.map((f) => ({ ...f, sent: true })));
			notice = { text: 'Sent. A maintainer will review your fixes. Thank you.', bad: false };
		} else {
			const issue = fixIssue(program, fixes);
			window.open(`https://github.com/uplbtools/gradesim/issues/new?${new URLSearchParams(issue)}`, '_blank', 'noopener');
			notice = { text: 'GitHub opened in a new tab with your fixes filled in. Submit the issue there to send them.', bad: false };
		}
	}

	const chain = $derived.by(() => {
		if (!selected || !model) return null;
		return new Set([selected, ...model.graph.ancestors(selected), ...model.graph.descendants(selected)]);
	});

	const wiResult = $derived(app.whatif && view ? whatIfMessage(view) : '');

	const colleges = programsByCollege();
	let shiftTo = $state('');
	const shift = $derived(shiftTo && view ? shiftEstimate(view, shiftTo, app.gwa) : null);

	// Academic years, each with its terms. Named courses come first, then the GE, HK, NSTP and elective slots.
	const years = $derived.by(() => {
		if (!view || !layout || !model) return [];
		const slot = (card: Card) => (model.byCode.get(card.code)!.genericRequirement ? 1 : 0);
		const out: { label: string; terms: { column: Column; f: ReturnType<typeof columnFacts>; name: string; sem?: number; gwa: number; cards: Card[]; failed: number }[] }[] = [];
		layout.list.forEach((column) => {
			const f = columnFacts(column, view);
			const dated = Number.isFinite(column.abs) && column.abs >= 0;
			const label = dated ? f.sub : f.name;
			if (out.at(-1)?.label !== label) out.push({ label, terms: [] });
			out.at(-1)!.terms.push({
				column,
				f,
				name: dated ? f.name : f.sub,
				sem: dated ? column.abs % 3 : undefined,
				gwa: f.isPast ? groupGWA(app.courses.filter((c) => termKeyToAbs(c.termKey) === column.abs), app.excluded).gwa : 0,
				cards: [...column.cards].sort((a, b) => slot(a) - slot(b) || a.code.localeCompare(b.code, undefined, { numeric: true })),
				failed: column.cards.filter((c) => c.status === 'failed' && !c.hypothetical).length
			});
		});
		return out;
	});
	const isDone = (t: (typeof years)[number]['terms'][number]) => t.f.isPast && t.f.tag !== 'Now';
	const split = (done: boolean) => years.map((y) => ({ ...y, terms: y.terms.filter((t) => isDone(t) === done) })).filter((y) => y.terms.length);
	const ahead = $derived(split(false));
	const past = $derived(split(true));
	const spare = $derived(view?.now.result.spare ?? []);
	const pastLine = $derived.by(() => {
		const terms = past.flatMap((y) => y.terms);
		const dated = terms.filter((t) => t.sem !== undefined);
		const mids = dated.filter((t) => t.sem === 2).length;
		const units = terms.reduce((n, t) => n + t.cards.filter((c) => c.status === 'passed' && !isNonGwaCourseCode(c.code)).reduce((u, c) => u + (Number(model?.byCode.get(c.code)?.units) || 0), 0), 0);
		return `${termsText(dated.length - mids)}${mids ? ` and ${mids} midyear${mids === 1 ? '' : 's'}` : ''} done, ${unitsText(units)} passed`;
	});

	async function focusCard(code: string) {
		await tick();
		const el = sheetEl?.querySelector<HTMLElement>(`.pl-row[data-primary][data-code="${CSS.escape(code)}"]`);
		for (let d = el?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
		el?.scrollIntoView({ block: 'nearest' });
		el?.focus({ preventScroll: true });
	}

	function select(code: string) {
		selected = selected === code ? null : code;
		if (selected && model) status = `${code} selected. ${model.graph.blocking[code] || 0} courses depend on it.`;
	}

	function goto(code: string) {
		selected = code;
		focusCard(code);
	}

	function setOptions(patch: Partial<typeof options>) {
		app.s.plannerOptions = { ...options, ...patch };
	}

	let menuOpen = $state(false);
	const CAPS = [[18, '18 units'], [21, '21 units'], ['checklist', "the checklist's load"]] as const;
	const moved = (text: string) => (text.startsWith("you'd") ? text : '');
	const effects = $derived.by(() => {
		if (!menuOpen || !view) return null;
		const v = view;
		const caps = CAPS.filter(([cap]) => cap !== options.cap)
			.map(([cap, label]) => [label, optionEffect(v, { cap })] as const)
			.filter(([, text]) => text.startsWith("you'd"))
			.map(([label, text]) => `With ${label}, ${text}`);
		return {
			cap: caps.join(' '),
			midyear: moved(optionEffect(v, { midyear: !options.midyear })),
			midyear9: moved(optionEffect(v, { midyear9: !options.midyear9 }))
		};
	});
	const skipped = $derived(options.skip ?? []);
	const offChoices = $derived.by(() => {
		if (!view) return [];
		const out: number[] = [];
		for (let abs = view.startAbs; out.length < 8; abs++) if (abs % 3 !== 2 && !skipped.includes(abs)) out.push(abs);
		return out;
	});
	const setSkip = (next: number[]) => setOptions({ skip: next.length ? next.sort((a, b) => a - b) : undefined });
	const petitions = $derived(Object.keys(app.s.plannerPetitions));
	// Programs whose major slots have no official course list yet, by their label on the check form.
	const CONFIRM_FORM: Record<string, string> = {
		BSAGRI: 'BS Agriculture (BSAGRI)',
		BSACHEM: 'BS Agricultural Chemistry (BSACHEM)',
		BSABE: 'BS Agricultural and Biosystems Engineering (BSABE)',
		BSABIO: 'BS Agricultural Biotechnology (BSABIO)',
		BSBIO: 'BS Biology (BSBIO)',
		BSEE: 'BS Electrical Engineering (BSEE)',
		BSFOR: 'BS Forestry (BSFOR)',
		BSHE: 'BS Human Ecology (BSHE)',
		BSSTAT: 'BS Statistics (BSSTAT)',
		BSDC: 'BS Development Communication (BSDC)',
		ASDC: 'Associate of Science in Development Communication (ASDC)'
	};
	// What the course check form sends without asking.
	const check = $derived.by(() => {
		const program = CONFIRM_FORM[app.program.code];
		if (!program || !model) return null;
		return {
			program,
			major: app.program.specializations?.[app.specialization ?? '']?.name,
			taken: unlistedCourses(model.courses, amisCourses(app.grades), app.s.substitutions)
		};
	});
	const canCheck = (c: PlanCourse) => !!check && c.code.startsWith('MAJ ') && !c.allow && !c.options;
	function checkSent() {
		checked = app.program.code;
		fixing = null;
		try {
			localStorage.setItem(CHECK_KEY, checked);
		} catch {
			/* storage blocked */
		}
	}
	const pickSpec = (c: PlanCourse) =>
		!app.specialization && Object.values(app.program.specializations ?? {}).some((s) => s.pools?.some((p) => p.slots.includes(c.code)));
	let compareOpen = $state(false);
	const majorsList = $derived(compareOpen && view ? compareMajors(view, app.fixes) : null);
	const subOptions = $derived(substituteOptions(app.program, app.gwa.completedCourses, app.s.substitutions));
	const geElectiveChoices = $derived.by(() => {
		const required = new Set((model?.courses ?? []).filter((c) => !c.genericRequirement).map((c) => c.code));
		return [...KNOWN_GE_CODES]
			.filter((code) => !code.includes('/') && !required.has(code) && UPLB_CATALOG[code])
			.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
	});

	function credit(code: string, taken: string) {
		const next = { ...app.s.substitutions };
		if (taken) next[code] = taken;
		else delete next[code];
		app.s.substitutions = next;
		acted = code;
		focusCard(code);
	}

	const moveChoices = $derived.by(() => {
		if (!view) return [];
		const out: number[] = [];
		const end = view.startAbs + Math.max(view.now.result.gradTermIndex, 0) + 3;
		for (let abs = view.startAbs; abs <= end; abs++) out.push(abs);
		return out;
	});

	function moveTo(code: string, abs: number) {
		app.s.plannerPins = { ...app.s.plannerPins, [code]: abs };
		acted = code;
		focusCard(code);
	}

	function act(name: 'passed' | 'failed' | 'inprogress' | 'undo', code: string) {
		if (!view) return;
		if (name === 'passed' || name === 'failed' || name === 'inprogress') {
			const next = { ...app.s.customCourseStatus };
			if (name === view.info[code].auto) delete next[code];
			else next[code] = name;
			app.s.customCourseStatus = next;
			status = name === 'inprogress' ? `${code} marked as taking now` : `${code} marked ${name}`;
		} else {
			const marks = { ...app.s.customCourseStatus };
			const pins = { ...app.s.plannerPins };
			delete marks[code];
			delete pins[code];
			app.s.customCourseStatus = marks;
			app.s.plannerPins = pins;
		}
		acted = code;
		focusCard(code);
	}

	function togglePetition(code: string, on: boolean) {
		const next = { ...app.s.plannerPetitions };
		if (on) next[code] = true;
		else delete next[code];
		app.s.plannerPetitions = next;
	}

	function clearWhatif() {
		app.whatif = null;
	}

	function closeMenu() {
		if (menu) menu.open = false;
	}

	function autoPlan() {
		app.s.plannerPins = {};
		closeMenu();
		status = 'Plan recomputed from scratch.';
	}

	function resetPlan() {
		closeMenu();
		if (!confirm('Reset the plan? This clears courses you marked passed or failed, courses you moved, and petitions. Your grades stay.')) return;
		app.s.customCourseStatus = {};
		app.s.plannerPins = {};
		app.s.plannerPetitions = {};
		clearWhatif();
	}

	function savePlan() {
		closeMenu();
		const plan = makePlanFile(app.s.selectedProgram, input);
		download(`gradesim-plan-${app.s.selectedProgram}-${today()}.json`, new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }));
		status = 'Plan saved as a file.';
	}

	async function loadPlan(file: File) {
		closeMenu();
		const r = parseImport(await file.text());
		if (r.kind !== 'plan') {
			notice = { text: r.kind === 'error' ? r.message : 'That file has grades, not a plan. Load it from the Grades tab.', bad: true };
			return;
		}
		if (r.plan.program !== app.s.selectedProgram) {
			const name = UPLB_PROGRAMS[r.plan.program].name;
			if (!confirm(`This plan is for ${name}. Switch to ${name} and load it? Your current marks and moves are replaced.`)) return;
		}
		app.applyPlan(r.plan);
		const saved = new Date(r.plan.savedAt);
		notice = { text: `Loaded the plan saved ${Number.isNaN(saved.getTime()) ? 'earlier' : saved.toLocaleDateString('en-CA')}.`, bad: false };
	}

	async function copyPlanLink() {
		closeMenu();
		if (!view || !model) return;
		const marks = { ...input.customCourseStatus };
		view.passed.forEach((code) => {
			if (model.byCode.has(code)) marks[code] = 'passed';
		});
		const plan = {
			...makePlanFile(model.code, { ...input, customCourseStatus: marks, substitutions: {} }),
			track: model.track,
			specialization: model.specialization,
			startAbs: view.startAbs
		};
		const url = await packLink(plan, location.origin + resolve('/'));
		notice = await navigator.clipboard.writeText(url).then(
			() => ({ text: 'The link is copied. It holds your plan and the courses you passed, with no grades.', bad: false }),
			() => ({ text: 'Your browser blocked the copy. Save the plan as a file and send that.', bad: true })
		);
	}

	function printPlan() {
		closeMenu();
		selected = null;
		sheetEl?.querySelectorAll('details').forEach((d) => (d.open = true));
		window.print();
	}

	function exportXlsx() {
		closeMenu();
		if (!view || !layout) return;
		const bytes = writeXlsx(buildPlannerSheets(exportModel(view, layout.list, layout.primary)));
		download(`gradesim-plan-${app.s.selectedProgram}-${today()}.xlsx`, new Blob([bytes as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
		status = 'Excel file downloaded.';
	}

	function onWindowClick(e: MouseEvent) {
		if (menu?.open && !menu.contains(e.target as Node)) menu.open = false;
	}

	function onKey(e: KeyboardEvent) {
		if (e.key !== 'Escape') return;
		if (menu?.open) menu.open = false;
		else if (selected) {
			const code = selected;
			selected = null;
			focusCard(code);
		}
	}

</script>

<svelte:window onclick={onWindowClick} onkeydown={onKey} onpointerdown={() => (notice = null)} />

{#snippet detail(code: string)}
	{#if view && model}
		{@const c = model.byCode.get(code)!}
		{@const i = view.info[code]}
		{@const card = layout?.primary[code]}
		{@const t = view.now.result.assignedTerm[code]}
		{@const slip = c.genericRequirement === 'elective' && view.slips[code] > 0 ? undefined : view.slips[code]}
		{@const deps = model.graph.edges.filter((e) => e.from === code).map((e) => e.to)}
		{@const past = i.tries.length > 0}
		{@const credited = !past && i.status === 'passed' && i.override === 'passed'}
		{@const fix = app.fixes.find((f) => f.code === code)}
		{@const offer = offeringLabel(c)}
		{@const canCredit = !c.genericRequirement && (app.s.substitutions[code] || (i.status !== 'passed' && subOptions.length))}
		{@const passBlock = i.status !== 'passed' && markConflict(view, code, 'passed')}
		{@const failBlock = i.status !== 'failed' && markConflict(view, code, 'failed')}
		{@const canTake = t !== undefined && !passBlock && card?.status !== 'locked' && i.status !== 'passed' && i.status !== 'inprogress'}
		<aside class="pl-detail" aria-label="Details for {code}">
			<div class="pl-detail-head">
				<div>
					<p class="pl-detail-code">{c.code} <StatusLabel status={card ? card.status : i.status === 'failed' ? 'failed' : 'planned'} label={card?.waitingOn ? `Waiting on ${card.waitingOn}` : undefined} /></p>
					<p class="pl-detail-title">{c.title}</p>
				</div>
				<button type="button" class="pl-close" aria-label="Close details" onclick={() => select(code)}><Icon name="x" /></button>
			</div>
			{#if restricted(c) && i.status !== 'passed'}
				<p class="pl-muted">{offer === 'Not offered lately' ? "AMIS hasn't offered this lately." : `Offered ${offer.toLowerCase().replace('only', 'sem only')}.`}</p>
			{/if}
			{#if i.status !== 'passed' && slip !== undefined}
				<p class="pl-fact" class:bad={slip > 0}>
					{#if slip > 0}
						<strong>Take this on time.</strong> A sem later moves your graduation by {slip === Infinity ? 'more than the plan can show' : termsText(termsLate(view, view.now.result.gradTermIndex, view.now.result.gradTermIndex + slip))}.
					{:else}
						You can take this a sem later and still graduate on time.
					{/if}
				</p>
			{/if}
			{#if c.options}
				<h4>Take one of these</h4>
				<ul class="pl-reqs">
					{#each c.options as o (o)}
						<li><strong>{o}</strong> {UPLB_CATALOG[o]?.title.replace(/\.$/, '') ?? ''}{view.passed.has(o) ? ', passed' : ''}</li>
					{/each}
				</ul>
			{/if}
			{#if c.alt?.length}
				<h4>Or take instead</h4>
				<ul class="pl-reqs">
					{#each c.alt as a (a)}
						<li><strong>{a}</strong> {UPLB_CATALOG[a]?.title.replace(/\.$/, '') ?? ''}{view.passed.has(a) ? ', passed' : ''}</li>
					{/each}
				</ul>
			{/if}
			{#if c.genericRequirement === 'ge' && !c.options && geElectiveChoices.length}
				<h4>GE electives in AMIS</h4>
				<ul class="pl-reqs">
					{#each geElectiveChoices as o (o)}
						<li><strong>{o}</strong> {(UPLB_CATALOG[o]?.title ?? '').replace(/^\(GE\)\.\s*/, '').replace(/\.$/, '')}{view.passed.has(o) ? ', passed' : ''}</li>
					{/each}
				</ul>
			{/if}
			{#if preGroups(c).length || c.co?.length || c.standing || c.coi || c.note}
				<h4>Requires</h4>
				<ul class="pl-reqs">
					{#each preGroups(c) as g, gi (gi)}
						<li>{@render group(g)}</li>
					{/each}
					{#each c.co || [] as x (x)}
						<li>Take with {@render group([x])} (corequisite)</li>
					{/each}
					{#if c.standing}<li>This needs {c.standing === 'rising-senior' ? 'incoming senior' : c.standing} standing, which GradeSim counts as {Math.round(STANDING_FRACTION[c.standing] * 100)}% of your units.</li>{/if}
					{#if c.coi}<li>Consent of instructor (COI) also works</li>{/if}
					{#if c.note}<li class="pl-muted">AMIS says {c.note}</li>{/if}
				</ul>
			{/if}
			{#if deps.length}
				<h4>Unlocks</h4>
				<p class="pl-deps">{#each deps as d (d)}{@render group([d])}{/each}</p>
			{/if}
			<div class="pl-actions pl-marks">
				{#if i.status !== 'passed' && !passBlock}<button type="button" class="btn btn-secondary" onclick={() => act('passed', code)}><Icon name="check" />Mark passed</button>{/if}
				{#if i.status !== 'failed' && !failBlock}<button type="button" class="btn btn-secondary" onclick={() => act('failed', code)}><Icon name="x" />{past || i.status === 'inprogress' ? 'Mark failed' : 'If I fail it'}</button>{/if}
			</div>
			{#if i.override || app.s.plannerPins[code] != null || canTake}
				<div class="pl-links">
					{#if canTake}<button type="button" class="textbtn" onclick={() => act('inprogress', code)}>I'm taking it now</button>{/if}
					{#if i.override || app.s.plannerPins[code] != null}<button type="button" class="textbtn" onclick={() => act('undo', code)}>{credited ? 'Unmark passed' : 'Undo my changes'}</button>{/if}
				</div>
			{/if}
			{#if t !== undefined && i.status !== 'passed' && i.status !== 'inprogress'}
				{@const at = view.startAbs + t}
				{@const pin = app.s.plannerPins[code]}
				<label class="field pl-move">Move to
					<select class="select" value={at} onchange={(e) => moveTo(code, +e.currentTarget.value)}>
						{#each [...new Set([at, ...moveChoices.filter((abs) => app.s.plannerPetitions[code] || offeredIn(c, semOfAbs(abs)))])].sort((a, b) => a - b) as abs (abs)}
							<option value={abs}>{termNameOfAbs(abs)}</option>
						{/each}
					</select>
				</label>
				{#if pin != null && pin !== at}<p class="pl-muted">{code} can't go in {termNameOfAbs(pin)}, so it stays in {termNameOfAbs(at)}.</p>{/if}
			{/if}
			{#if credited}<p class="pl-muted">You marked {code} passed, and GradeSim has no grade for it. <a href="#grades">Add its grade</a> to put it in the right sem.</p>{/if}
			{#if failBlock}<p class="pl-muted">{failBlock.code} is passed, so {code} can't be marked failed.</p>{/if}
			{#if passBlock}<p class="pl-muted">{passBlock.pre} is failed, so {code} can't be marked passed.</p>{/if}
			{#if acted === code && sum}<p><strong>{sum.headline}.{sum.deltaText ? ` ${sum.deltaText}.` : ''}</strong></p>{/if}
			{#if restricted(c) && i.status !== 'passed'}
				<label class="pl-petition">
					<input type="checkbox" checked={!!app.s.plannerPetitions[code]} onchange={(e) => togglePetition(code, e.currentTarget.checked)} />
					<span>Plan on a petition<small>A petition needs about 10 students and approval from the department, the college and OVCAA.</small></span>
				</label>
			{/if}
			{#if canCredit}
				<details class="pl-more" open={fixing === code || !!fix || !!app.s.substitutions[code]}>
					<summary><Icon name="chevron" size={16} />Credit or fix this course</summary>
					<label class="field pl-credit">
						Credit a course you passed
						<select class="select" value={app.s.substitutions[code] ?? ''} onchange={(e) => credit(code, e.currentTarget.value)}>
							<option value="">None</option>
							{#if app.s.substitutions[code]}<option value={app.s.substitutions[code]}>{app.s.substitutions[code]}</option>{/if}
							{#each subOptions as o (o.code)}<option value={o.code.toUpperCase().trim()}>{o.code}, {unitsText(o.units)}, {formatGrade(String(o.grade))}</option>{/each}
						</select>
						<small>It counts as {code} in your plan and on the Grades tab.</small>
					</label>
					{@render fixLine(c, fix)}
				</details>
			{:else if !c.genericRequirement}
				{@render fixLine(c, fix)}
			{:else if pickSpec(c) || canCheck(c)}
				{@render checkLine(c)}
			{/if}
		</aside>
	{/if}
{/snippet}

{#snippet checkLine(c: PlanCourse)}
	{#if fixing === 'check' && check}
		<CourseCheck {...check} onsent={checkSent} oncancel={() => (fixing = null)} />
	{:else}
		<p class="pl-muted">
			{pickSpec(c) ? `Pick your ${specLabel.toLowerCase()} at the top to see which courses count here.` : "GradeSim doesn't know yet which courses count here."}
			{#if canCheck(c) && checked === app.program.code}You told us what you took. Thank you!{/if}
		</p>
		{#if canCheck(c)}
			<p class="pl-fixline">
				<button type="button" class="textbtn" onclick={() => (fixing = 'check')}>{checked === app.program.code ? 'Send more' : 'Tell us what you took'}</button>
			</p>
		{/if}
	{/if}
{/snippet}

{#snippet fixLine(c: PlanCourse, fix: ChecklistFix | undefined)}
	{#if fixing === c.code}
		<FixForm course={c} onsave={saveFix} oncancel={() => (fixing = null)} />
	{:else if fix}
		<p class="pl-muted">
			Your fix is in your plan{fix.sent ? ' and was sent' : ''}.
			{#if !fix.sent}<button type="button" class="textbtn" onclick={sendFixes}>Send to UPLB Tools</button>{/if}
			<button type="button" class="textbtn" onclick={() => (fixing = c.code)}>Change it</button>
		</p>
	{:else}
		<p class="pl-fixline"><button type="button" class="textbtn" onclick={() => (fixing = c.code)}>Fix this course</button></p>
	{/if}
{/snippet}

{#snippet group(codes: string[])}
	{#each codes as code, k (code)}
		{@const inList = model?.byCode.has(code)}
		{@const st = view?.passed.has(code) ? 'passed' : view?.failures.some((f) => f.code === code) ? 'failed' : inList ? 'todo' : 'outside'}
		{#if k > 0}<span class="pl-or"> or </span>{/if}
		{#if inList}
			<button type="button" class="pl-link st-{st}" onclick={() => goto(code)}><Icon name={st === 'passed' ? 'check' : st === 'failed' ? 'x' : 'planned'} size={14} />{code}</button>
		{:else}
			<span class="pl-link st-{st}"><Icon name="planned" size={14} />{code}<small class="pl-outside">, not in your checklist</small></span>
		{/if}
	{/each}
{/snippet}

{#snippet yearList(list: typeof years)}
	{#if view && layout && model}
	{#each list as year (year.label)}
		<section class="pl-year" aria-label={year.label}>
			<h3>{year.label}</h3>
			{#each year.terms as term (term.column.abs)}
						{@const f = term.f}
						<details class="pl-term" class:past={f.isPast} data-sem={term.sem} open={wide ? !f.isPast || f.tag === 'Now' || term.failed > 0 : f.tag === 'Now' || f.tag === 'Next' || term.failed > 0}>
							<summary>
								<Icon name="chevron" size={16} />
								<span class="pl-term-name">{term.name}</span>
								{#if f.tag === 'Next' || f.tag === 'Now'}<span class="pl-term-tag">{f.tag === 'Next' ? 'next' : 'now'}</span>{/if}
								<span class="pl-term-facts">
									{#if term.failed}<span class="bad">{term.failed} failed</span>{/if}
									{#if term.gwa}<span>GWA {term.gwa.toFixed(4)}</span>{/if}
									{#if f.future && !f.isMid && f.units > 18}<span class="warn">heavy</span>{/if}
									<span class:warn={f.loud}>{#if f.loud}<Icon name="alert" size={13} />{/if}{f.off ? 'Off' : f.cap ? `${f.units} of ${f.cap} units` : unitsText(f.units)}</span>
								</span>
							</summary>
							{#if f.warn}<p class="pl-term-warn">{f.warn}</p>{/if}
							{#if f.tag === 'Now' && term.column.abs === view.startAbs && term.cards.some((c) => c.status !== 'inprogress')}<p class="pl-off">This sem has started. Open each course you're taking and pick I'm taking it now.</p>{/if}
							<ul class="pl-rows" class:nograde={!term.cards.some((c) => c.grade)}>
								{#each term.cards as card (card)}
									{@const c = model.byCode.get(card.code)!}
									{@const facts = cardFacts(card, view)}
									{@const isPrimary = layout.primary[card.code] === card}
									{@const word = card.status === 'passed' || card.status === 'planned' || card.status === 'ready' ? '' : facts.statusLabel}
									<li>
										<button
											type="button"
											class="pl-row st-{card.status}"
											class:history={card.history || card.hypothetical}
											class:generic={!!c.genericRequirement}
											class:chain={chain?.has(card.code) && !(selected === card.code && isPrimary)}
											class:dim={chain && !chain.has(card.code)}
											data-code={card.code}
											data-primary={isPrimary ? '1' : undefined}
											aria-pressed={selected === card.code && isPrimary}
											aria-label="{c.code}, {c.title}. {facts.statusLabel}{facts.crit ? ', take on time' : ''}. {unitsText(Number(c.units) || 0)}{card.grade ? `, grade ${card.grade}` : ''}.{card.waitingOn ? ` Waiting on ${card.waitingOn}.` : ''}"
											onclick={() => select(card.code)}
										>
											<span class="pl-mark"><Icon name={STATUS[card.status][0] as IconName} size={16} /></span>
											<span class="pl-code">{c.code}</span>
											<span class="pl-title">{c.title}</span>
											<span class="pl-row-note" class:warn={facts.note?.warn}>
												{[facts.note?.text ?? word, card.pinned ? 'Moved by you' : '', facts.crit ? 'Take on time' : ''].filter(Boolean).join(', ')}
											</span>
											<span class="pl-row-units">{c.units}</span>
											<span class="pl-row-grade">{card.grade ?? ''}</span>
										</button>
										{#if isPrimary && selected === card.code}{@render detail(card.code)}{/if}
									</li>
								{:else}
									{#if !f.off}<li class="pl-empty">Nothing offered that fits</li>{/if}
								{/each}
							</ul>
							{#if f.off}<p class="pl-off">You're taking this sem off. <button type="button" class="textbtn" onclick={() => setSkip(skipped.filter((a) => a !== term.column.abs))}>Take it after all</button></p>{/if}
							{#if f.tag === 'Next' || f.tag === 'Now'}
								{@const codes = term.cards.filter((c) => !model.byCode.get(c.code)?.genericRequirement && c.status !== 'passed' && c.status !== 'failed').map((c) => c.code)}
								{@const cleanCodes = [...new Set(codes.map((c) => c.replace(/ \(\d+\)$/, '')))]}
								{#if cleanCodes.length}
									<a
										class="textbtn pl-roomtba"
										href={roomTbaLink(term.column.abs, cleanCodes, app.program.code)}
										target="_blank"
										rel="external noopener"
										onclick={(e) => {
											if (!onRoomTba) return;
											e.preventDefault();
											onRoomTba({ term: amisTerm(term.column.abs), codes: cleanCodes, program: app.program.code });
										}}
									>
										Plan sections in Room TBA <Icon name="external" size={14} />
									</a>
								{/if}
							{/if}
							{#if term.column.abs === view.startAbs && spare.length}
								<details class="pl-term pl-also">
									<summary><Icon name="chevron" size={16} />You can also take {spare.length} other course{spare.length === 1 ? '' : 's'}</summary>
									<p class="pl-muted">You can take these next sem too. Pick one if a class you planned is full.</p>
									<ul class="pl-rows nograde">
										{#each spare as code (code)}
											{@const c = model.byCode.get(code)!}
											<li>
												<button type="button" class="pl-row" class:generic={!!c.genericRequirement} data-also={code} onclick={() => goto(code)}>
													<span class="pl-mark"><Icon name="ready" size={16} /></span>
													<span class="pl-code">{c.code}</span>
													<span class="pl-title">{c.title}</span>
													<span class="pl-row-note">Planned for {absLabel(view.startAbs + view.now.result.assignedTerm[code])}</span>
													<span class="pl-row-units">{c.units}</span>
												</button>
											</li>
										{/each}
									</ul>
								</details>
							{/if}
						</details>
			{/each}
		</section>
	{/each}
	{/if}
{/snippet}

{#if !view || !layout || !sum || !model}
	<Notice>The planner doesn't have a checklist for this program yet.</Notice>
{:else}
	<div class="planner" class:embedded>
		{#if notice}
			<Notice tone={notice.bad ? 'bad' : 'ok'} live>{notice.text}</Notice>
		{:else if !app.s.programPicked && app.s.selectedProgram === DEFAULT_PROGRAM && app.shared == null}
			<p class="pl-program-hint">Showing BS Computer Science by default. Pick your program at the top.</p>
		{/if}

		<div class="pl-top">
		<section class="pl-summary" aria-live="polite">
			<p class="pl-print-only">{app.program.name}</p>
			<h2 class="pl-grad" data-testid="grad-term">
				<span>{sum.headline}</span>
				{#if sum.deltaText}<span class="pl-delta" class:ok={sum.deltaOk}><Icon name={sum.deltaOk ? 'check' : 'alert'} />{sum.deltaText}</span>{/if}
			</h2>
			<p class="pl-sub">{#each sum.sub.split(/(\d+)/) as part, i (i)}{#if i % 2}<strong class="pl-num">{part}</strong>{:else}{part}{/if}{/each}</p>
			<p class="pl-sub">{#if quality.confident}Unofficial guide.{:else}<strong>Rough guide.</strong> {quality.reasons.join(' ')}{/if} Always verify with the OUR and your adviser.</p>
			{#if midHint}<p class="pl-sub">{midHint} <button type="button" class="textbtn" onclick={() => setOptions({ midyear: true })}>Take classes in midyear</button></p>{/if}
			{#if sum.costs.length || view.conflicts.length}
				<ul class="pl-costs">
					{#each sum.costs as c (c.code)}
						<li class:bad={c.cost > 0}>
							<Icon name={c.cost > 0 ? 'x' : 'check'} size={16} />
							<span><strong>{c.code}</strong> {c.source === 'whatif' ? 'in the what-if' : c.past ? 'failed' : 'marked failed'}, {c.cost > 0 ? `${termsText(c.cost)} later` : 'no delay'}</span>
						</li>
					{/each}
					{#each view.conflicts as c (c.code + c.pre)}
						<li class="bad">
							<Icon name="alert" size={16} />
							<span><strong>{c.code}</strong> is passed, so its prerequisite {c.pre} can't be failed. Check the mark on {c.pre}.</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="pl-controls">
			{#if wide}
				<div class="pl-view" role="group" aria-label="Show the plan as">
					<button type="button" aria-pressed={mode === 'map'} onclick={() => setMode('map')}>Map</button>
					<button type="button" aria-pressed={mode === 'compact'} onclick={() => setMode('compact')}>Compact</button>
					<button type="button" aria-pressed={mode === 'sheet'} onclick={() => setMode('sheet')}>Sheet</button>
				</div>
			{/if}
			<details class="pl-menu" bind:this={menu} ontoggle={(e) => (menuOpen = e.currentTarget.open)}>
				<summary class="btn btn-secondary">Plan settings<Icon name="chevron" /></summary>
				<div class="pl-menu-pop">
					<label class="pl-menu-item pl-field">
						Max load per sem
						<select class="select" value={String(options.cap)} onchange={(e) => setOptions({ cap: Number(e.currentTarget.value) || 'checklist' })}>
							<option value="15">15 units</option>
							<option value="18">18 units</option>
							<option value="21">21 units (labs)</option>
							<option value="checklist">The checklist's load</option>
						</select>
						{#if effects?.cap}<small>{effects.cap}</small>{/if}
					</label>
					<label class="pl-menu-item pl-field">
						Min load per sem
						<select class="select" value={String(options.minLoad || 0)} onchange={(e) => setOptions({ minLoad: Number(e.currentTarget.value) })}>
							<option value="0">None</option>
							<option value="12">12 units</option>
							<option value="15">15 units</option>
							<option value="18">18 units</option>
						</select>
					</label>
					<label class="pl-menu-item pl-field">
						Take a sem off
						<select class="select" value="" onchange={(e) => { const abs = Number(e.currentTarget.value); e.currentTarget.value = ''; if (abs) { setSkip([...skipped, abs]); closeMenu(); } }}>
							<option value="">Pick a sem</option>
							{#each offChoices as abs (abs)}<option value={abs}>{absLabel(abs)}</option>{/each}
						</select>
					</label>
					{#if app.program.specializations}
						<label class="pl-menu-item pl-field">
							{specLabel}
							<select class="select" value={app.specialization ?? ''} onchange={(e) => app.setSpecialization(e.currentTarget.value)}>
								<option value="">Not chosen yet</option>
								{#each Object.entries(app.program.specializations) as [key, s] (key)}
									<option value={key}>{s.name}</option>
								{/each}
							</select>
						</label>
					{/if}
					<label class="pl-menu-item pl-check"><input type="checkbox" checked={options.midyear} onchange={(e) => setOptions({ midyear: e.currentTarget.checked })} /> <span>Take classes in midyear{#if effects?.midyear}<small>With this {options.midyear ? 'off' : 'on'}, {effects.midyear}</small>{/if}</span></label>
					{#if options.midyear}<label class="pl-menu-item pl-check pl-indent"><input type="checkbox" checked={options.midyear9} onchange={(e) => setOptions({ midyear9: e.currentTarget.checked })} /> <span>Up to 9 units (Dean's approval){#if effects?.midyear9}<small>With this {options.midyear9 ? 'off' : 'on'}, {effects.midyear9}</small>{/if}</span></label>{/if}
					<hr class="pl-menu-sep" />
					<button type="button" class="pl-menu-item" onclick={autoPlan}>Auto-plan again</button>
					{#if petitions.length}
						<button type="button" class="pl-menu-item" onclick={() => (app.s.plannerPetitions = {})}>Clear petitions<small>{petitions.join(', ')}</small></button>
					{/if}
					<button type="button" class="pl-menu-item" onclick={copyPlanLink}>Copy a link to this plan</button>
					<details class="pl-more">
						<summary class="pl-menu-item">More<Icon name="chevron" size={16} /></summary>
						<button type="button" class="pl-menu-item" onclick={savePlan}>Save plan</button>
						<button type="button" class="pl-menu-item" onclick={() => planInput?.click()}>Load plan</button>
						<button type="button" class="pl-menu-item" onclick={exportXlsx}>Export to Excel</button>
						<button type="button" class="pl-menu-item" onclick={printPlan}>Print</button>
						<button type="button" class="pl-menu-item pl-danger" onclick={resetPlan}>Reset plan</button>
					</details>
				</div>
			</details>
			<input
				bind:this={planInput}
				type="file"
				accept=".json,application/json"
				hidden
				onchange={(e) => {
					const f = e.currentTarget.files?.[0];
					e.currentTarget.value = '';
					if (f) loadPlan(f);
				}}
			/>
		</section>
		</div>

		<p class="pl-result" aria-live="polite">{#if wiResult}{wiResult} <button class="textbtn" type="button" onclick={clearWhatif}>Clear</button>{/if}</p>

		{#if !embedded && app.shared == null && app.program.specializations}
			<details class="pl-majors" bind:open={compareOpen}>
				<summary class="textbtn">Compare {specLabel.toLowerCase()}s</summary>
				{#if app.program.specializationWhen}<p class="pl-muted">{app.program.specializationWhen}</p>{/if}
				{#if majorsList}
					<ul class="mj-list">
						{#each majorsList as m (m.key)}
							<li class:on={app.specialization === m.key}>
								<div class="mj-head">
									<strong>{m.name}</strong>
									<span class="mj-meta">{m.gradLabel}, {unitsText(m.unitsLeft)} left{#if app.hasData}, {m.counted} counted{/if}</span>
								</div>
								{#if m.note}<p class="pl-muted mj-note">{m.note}</p>{/if}
								{#if app.specialization === m.key}
									<span class="mj-cur">Current</span>
								{:else}
									<button type="button" class="textbtn mj-use" aria-label="Use {m.name}" onclick={() => app.setSpecialization(m.key)}>Use</button>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</details>
		{/if}

		{#if !embedded && app.shared == null && app.hasData}
			<details class="pl-key"><summary>Course status key</summary><p>Check marks show passed courses. An arrow marks a course available now. A circle marks a planned course. A lock marks a missing prerequisite. Retakes are labeled on the course.</p></details>
			<details class="pl-shift" open={!!shiftTo}>
				<summary class="textbtn">Compare programs</summary>
				<label>
					Shift to
					<select class="select" bind:value={shiftTo}>
						<option value="">Pick a program</option>
						{#each colleges as g (g.college)}
							<optgroup label={g.name}>
								{#each g.programs.filter((p) => p.available && p.code !== app.program.code) as p (p.code)}
									<option value={p.code}>{p.name}</option>
								{/each}
							</optgroup>
						{/each}
					</select>
				</label>
				{#if shift}
					{#if shift.timeline}
						{@const t = shift.timeline}
						{@const max = Math.max(...t.rows.map((r) => r.sems))}
						<div class="sh-time" role="img" aria-label={shift.line}>
							{#each t.rows as r (r.label)}
								<div class="sh-row">
									<span class="sh-name">{r.label}</span>
									<span class="sh-when">{r.when}</span>
									<span class="sh-bar" style:grid-template-columns="repeat({max}, 1fr)">
										{#each [...Array(r.sems).keys()] as k (k)}<span class:diff={k >= r.sems - r.extra}></span>{/each}
									</span>
								</div>
							{/each}
							<span class="sh-diff"><Icon name="clock" size={14} />{t.diff}</span>
							<span class="sh-axis"><span>{t.start}</span><span>{max} sems</span></span>
						</div>
						{#if shift.takes}<p class="pl-muted">{shift.takes}</p>{/if}
					{:else}
						<p class="pl-result">{shift.line}</p>
					{/if}
					<p class="sh-head">{shift.count}</p>
					<ul class="sh-chips">
						{#each shift.chips as c (c.code)}
							<li class="sh-chip {c.state}">{c.code}<span class="visually-hidden">{c.state === 'slot' ? ', counts' : c.state === 'elective' ? ', counts as an elective' : ", doesn't count"}</span></li>
						{/each}
					</ul>
					<p class="sh-legend"><span class="sh-chip slot">Required</span><span class="sh-chip elective">Elective</span><span class="sh-chip none">Doesn't count</span></p>
					<ul class="sh-rules">
						{#each shift.rules as r (r.label)}
							<li class={r.ok ? 'ok' : 'bad'}>
								<Icon name={r.ok ? 'check' : 'x'} size={16} />
								<span>{r.label}</span>
								{#if r.have}<span class="sh-have">You have {r.have}</span>{/if}
							</li>
						{/each}
					</ul>
					<p class="pl-muted">{shift.note}</p>
					<p class="sh-foot pl-muted">This is an estimate from your AMIS grades.</p>
					<button type="button" class="textbtn" onclick={() => { app.selectProgram(shiftTo); shiftTo = ''; }}>Plan in {UPLB_PROGRAMS[shiftTo].name}</button>
				{/if}
			</details>
		{/if}

		{#if app.fixes.length}
			<section class="pl-fixes" aria-label="Your fixes to this checklist">
				<h3>Your fixes to this checklist</h3>
				<ul>
					{#each app.fixes as f (f.code)}
						<li>
							<span><strong>{f.code}</strong> {fixText(f)}{f.sent ? ' (sent)' : ''}</span>
							<button type="button" class="textbtn" onclick={() => app.setFixes(app.fixes.filter((x) => x !== f))}>Undo</button>
						</li>
					{/each}
				</ul>
				<p class="pl-muted">Your plan already uses these. Sending them lets UPLB Tools fix the checklist for everyone. Only the fixes are sent, never your grades.</p>
				<div class="pl-actions">
					{#if app.fixes.some((f) => !f.sent)}<button type="button" class="btn btn-secondary" onclick={sendFixes}><Icon name="upload" />Send to UPLB Tools</button>{/if}
				</div>
			</section>
		{/if}

		{#if wide && mode !== 'sheet' && view && layout}
			<PlanMap {view} columns={layout.list} primary={layout.primary} {selected} onselect={select} {detail} compact={mode === 'compact'} />
		{:else}
			<div class="pl-sheet" data-testid="planner-sheet" bind:this={sheetEl}>
				{@render yearList(ahead)}
				{#if past.length}
					<details class="pl-term pl-past">
						<summary><Icon name="chevron" size={16} />{pastLine}</summary>
						{@render yearList(past)}
					</details>
				{/if}
			</div>
		{/if}

		<p class="pl-muted pl-how">GradeSim puts each course in the earliest sem its prerequisites and AMIS offerings allow.</p>

		<div class="pl-fixes pl-add">
			{#if fixing === 'add'}
				<FixForm onsave={saveFix} oncancel={() => (fixing = null)} />
			{:else}
				<button type="button" class="textbtn" onclick={() => (fixing = 'add')}>Add a course the checklist is missing</button>
			{/if}
		</div>

		<span class="visually-hidden" aria-live="polite">{status}</span>
	</div>
{/if}
