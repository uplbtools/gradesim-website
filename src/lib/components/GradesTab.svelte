<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { app, download } from '#lib/app.svelte.ts';
	import {
		formatGrade,
		gradeTone,
		groupCourses,
		substituteOptions,
		termKeyToAbs,
		type SemNo
	} from '#lib/grades.ts';
	import {
		carriedGrade,
		groupGWA,
		NON_NUMERIC_GRADES,
		scholarFor,
		scholarHolds,
		standingGuideTier
	} from '#lib/rules.ts';
	import { makeBackup, removeCourse, setGrade, VALID_GRADES } from '#lib/importers.ts';
	import { packLink } from '#lib/link.ts';
	import { clearsStorage } from '#lib/browser.ts';
	import { calendarAbs, today, unitsText } from '#lib/planner.ts';
	import { removalKey } from '#lib/requirements.ts';
	import Icon from './Icon.svelte';
	import Summary from './Summary.svelte';
	import ProgramPrompt from './ProgramPrompt.svelte';
	import FileButton from './FileButton.svelte';
	import GradeEditor from './GradeEditor.svelte';
	import SimpleGwaCard from './SimpleGwaCard.svelte';

	let {
		extension,
		onExtension,
		onFile,
		semesterOpen = false,
		importOpen = false,
		onToggleSemester,
		onToggleImport,
		semesterPanel,
		importPanel
	}: {
		extension: 'checking' | 'found' | 'empty' | 'missing';
		onExtension: () => void;
		onFile: (f: File) => void;
		semesterOpen?: boolean;
		importOpen?: boolean;
		onToggleSemester?: () => void;
		onToggleImport?: () => void;
		semesterPanel?: Snippet;
		importPanel?: Snippet;
	} = $props();

	let view = $state<'term' | 'year'>('term');
	let editing = $state(false);
	let sharing = $state(true);
	let saved = $state('');
	let subReq = $state('');
	let subTaken = $state('');

	const nowAbs = calendarAbs();
	const thisAy = Math.floor(nowAbs / 3);
	const baseYears = Array.from({ length: 12 }, (_, i) => thisAy - i);
	const yearOptions = (ay: number) => (baseYears.includes(ay) ? baseYears : [...baseYears, ay].sort((a, b) => b - a));

	const groups = $derived(groupCourses(app.courses, view));
	const latestGwa = $derived(groupCourses(app.courses, 'term').map((g) => groupGWA(g.courses, app.excluded).gwa).find((gwa) => gwa > 0) ?? 0);
	const latestTier = $derived(standingGuideTier(latestGwa));
	const subCount = $derived(Object.keys(app.s.substitutions).length);
	const holds = $derived(scholarHolds(app.courses));
	const subOptions = $derived(substituteOptions(app.program, app.gwa.completedCourses, app.s.substitutions));
	const required = $derived([...app.programCourses].sort((a, b) => a.code.localeCompare(b.code)));
	const SOURCE = { extension: 'the extension', file: 'a file or a link', manual: 'what you entered by hand' };

	function addSub() {
		if (!subReq || !subTaken) return;
		app.s.substitutions = { ...app.s.substitutions, [subReq]: subTaken };
		subReq = '';
		subTaken = '';
	}

	function removeSub(req: string) {
		const next = { ...app.s.substitutions };
		delete next[req];
		app.s.substitutions = next;
	}

	function exportBackup() {
		const json = JSON.stringify(makeBackup(app.s), null, 2);
		download(`elbi-gradesim-grades-${today()}.json`, new Blob([json], { type: 'application/json' }));
	}

	let link = $state<'copied' | 'failed' | null>(null);
	let qr = $state('');
	const gradesLink = () => packLink(makeBackup(app.s), location.origin + resolve('/'));
	async function copyLink() {
		link = await navigator.clipboard.writeText(await gradesLink()).then(
			() => 'copied' as const,
			() => 'failed' as const
		);
	}

	async function toggleQr() {
		if (qr) return void (qr = '');
		const { renderSVG } = await import('uqr');
		qr = 'data:image/svg+xml,' + encodeURIComponent(renderSVG(await gradesLink(), { ecc: 'L', border: 2 }));
	}

	let wipes = $state(false);
	onMount(async () => {
		if (clearsStorage(navigator.userAgent)) wipes = !(await navigator.storage?.persist?.());
	});

	function clearAll() {
		if (!confirm("Clear everything GradeSim saved in this browser? Your grades, left-out courses, substitutions and plan are removed. This can't be undone, so copy a link to your grades first if you want to keep them.")) return;
		app.clear();
	}
</script>

<div class="grades">
	<div class="home-summary">
		<Summary />
		{#if app.gwa.gwa > 0 && sharing}<div class="home-card"><SimpleGwaCard onClose={() => (sharing = false)} /></div>{/if}
	</div>
	<details class="standing-guide">
		<summary>Academic standing guide</summary>
		<ul class="standing-scale">
			<li class:current={latestTier === 'university'}><strong>University Scholar</strong><span>1.4500 or better</span>{#if latestTier === 'university'}<span class="current-label">Your latest sem</span>{/if}</li>
			<li class:current={latestTier === 'college'}><strong>College Scholar</strong><span>Above 1.4500 to 1.7500</span>{#if latestTier === 'college'}<span class="current-label">Your latest sem</span>{/if}</li>
			<li class:current={latestTier === 'honor'}><strong>Honor Roll</strong><span>Above 1.7500 to 2.0000</span>{#if latestTier === 'honor'}<span class="current-label">Your latest sem</span>{/if}</li>
			<li class:current={latestTier === 'good'}><strong>Good Standing</strong><span>Above 2.0000 to 3.0000</span>{#if latestTier === 'good'}<span class="current-label">Your latest sem</span>{/if}</li>
			<li class:current={latestTier === 'needs-improvement'}><strong>Needs Improvement</strong><span>Above 3.0000</span>{#if latestTier === 'needs-improvement'}<span class="current-label">Your latest sem</span>{/if}</li>
		</ul>
	</details>
	{#if app.needsProgram}<ProgramPrompt />{/if}
	<div class="toolbar">
		<div class="seg" role="group" aria-label="Group courses">
			<button type="button" aria-pressed={view === 'term'} onclick={() => (view = 'term')}>By sem</button>
			<button type="button" aria-pressed={view === 'year'} onclick={() => (view = 'year')}>By year</button>
		</div>
		<button class="btn btn-secondary" type="button" aria-expanded={editing} onclick={() => (editing = !editing)}>
			<Icon name="pencil" />{editing ? 'Done editing' : 'Add or edit grades'}
		</button>
		{#if onToggleSemester}
			<button class="btn btn-secondary toggle-action" type="button" aria-expanded={semesterOpen} onclick={onToggleSemester}>
				<Icon name="plus" size={16} />Add a semester
			</button>
		{/if}
		{#if onToggleImport}
			<button class="btn btn-secondary toggle-action" type="button" aria-expanded={importOpen} onclick={onToggleImport}>
				<Icon name="upload" size={16} />Import grades
			</button>
		{/if}
		{#if app.gwa.gwa > 0}
			<button class="btn btn-secondary card-action" type="button" aria-expanded={sharing} onclick={() => (sharing = !sharing)}>
				<Icon name="award" />{sharing ? 'Hide GWA card' : 'Show GWA card'}
			</button>
		{/if}
	</div>

	{@render semesterPanel?.()}
	{@render importPanel?.()}

	{#if editing}
		<section class="card" aria-labelledby="add-title">
			<h2 id="add-title" class="h">Add a course</h2>
			<GradeEditor />
		</section>
	{/if}

	{#each groups as g, i (g.key)}
		{@const group = groupGWA(g.courses, app.excluded)}
		{@const gwa = group.gwa}
		{@const scholar = scholarFor({ ...group, hasHold: g.courses.some((c) => holds.has(c.termKey)) })}
		{@const termAbs = view === 'term' ? termKeyToAbs(g.key) : null}
		<details class="group" open={editing || i === 0}>
			<summary>
				<Icon name="chevron" size={16} />
				<h2>{g.label}</h2>
				{#if scholar}<span class="badge">{scholar}</span>{/if}
				<span class="ggwa">{gwa > 0 ? `GWA ${gwa.toFixed(4)}` : 'No GWA yet'}</span>
			</summary>
			{#if editing && termAbs != null}
				{@const termAy = Math.floor(termAbs / 3)}
				{@const termSem = ((termAbs % 3) + 1) as SemNo}
				<div class="term-edit">
					<label>
						<span class="visually-hidden">Academic year for {g.label}</span>
						<select
							class="select mini"
							value={termAy}
							onchange={(e) => app.moveTerm(g.key, Number(e.currentTarget.value), termSem)}
						>
							{#each yearOptions(termAy) as y (y)}
								<option value={y}>AY {y}-{String(y + 1).slice(2)}</option>
							{/each}
						</select>
					</label>
					<label>
						<span class="visually-hidden">Semester for {g.label}</span>
						<select
							class="select mini"
							value={termSem}
							onchange={(e) => app.moveTerm(g.key, termAy, Number(e.currentTarget.value) as SemNo)}
						>
							<option value={1}>1st sem</option>
							<option value={2}>2nd sem</option>
							<option value={3}>Midyear</option>
						</select>
					</label>
				</div>
			{/if}
			<ul>
				{#each g.courses as c (c.id)}
					{@const tone = gradeTone(c.grade)}
					{@const nonNumeric = (NON_NUMERIC_GRADES as readonly string[]).includes(c.grade) || !c.grade}
					{@const out = app.excluded.has(c.id)}
					{@const raw = c.removalFrom ?? c.grade}
					<li class:out>
						<div class="info">
							<span class="code">{c.code}</span>
							<span class="title">{c.title}</span>
							{#if carriedGrade(c, app.courses) != null}<span class="title">Counts as {carriedGrade(c, app.courses)!.toFixed(2)}, your final {c.code} grade</span>{/if}
							{#if !editing && parseFloat(raw) === 4}
								{@const key = removalKey(c.termKey, c.code)}
								<select class="select removal" aria-label="Removal exam result for {c.code}" value={app.s.removals[key] ?? ''} onchange={(e) => app.setRemoval(key, e.currentTarget.value)}>
									<option value="">Not removed yet, 5.00 after a year</option>
									<option value="pass">Passed removal, 3.00</option>
									<option value="fail">Failed removal, 5.00</option>
								</select>
							{/if}
						</div>
						<div class="right">
							{#if editing}
								{#if saved === c.id}<span class="saved" role="status"><Icon name="check" size={14} />Saved</span>{/if}
								<label>
									<span class="visually-hidden">Grade for {c.code}</span>
									<select class="select mini" value={raw} onchange={(e) => { app.editGrades(setGrade(app.s.gradesData!, c.termKey, c.id, e.currentTarget.value)); saved = c.id; }}>
										<option value="">No grade yet</option>
										{#each VALID_GRADES as v (v)}<option value={v}>{v}</option>{/each}
										{#if raw && !VALID_GRADES.includes(raw)}<option value={raw}>{raw}</option>{/if}
									</select>
								</label>
								<button class="iconbtn" type="button" aria-label="Remove {c.code} from {c.termLabel}" onclick={() => app.editGrades(removeCourse(app.s.gradesData!, c.termKey, c.id))}>
									<Icon name="trash" />
								</button>
							{/if}
							{#if !nonNumeric && (editing || out)}
								<button
									class="excl"
									type="button"
									aria-pressed={out}
									aria-label={out ? `Count ${c.code} in your GWA again` : `Leave ${c.code} out of your GWA`}
									onclick={() => app.toggleExcluded(c.id)}
								>
									{out ? 'Left out' : 'Leave out'}
								</button>
							{/if}
							<span class="units">{unitsText(c.units)}</span>
							{#if !editing}
								<span class="grade {c.grade ? tone : 'none'}">
									{#if tone === 'failed'}<Icon name="x" size={14} />{:else if tone === 'other' && c.grade}<Icon name="alert" size={14} />{/if}
									{c.grade ? formatGrade(c.grade) : 'No grade yet'}
								</span>
							{/if}
						</div>
					</li>
				{/each}
			</ul>
		</details>
	{/each}

	<div class="card folds">
		<details class="fold">
			<summary><Icon name="chevron" size={16} />{`Course substitutions${subCount ? ` (${subCount})` : ''}`}</summary>
			{#if subCount}
				<ul class="subs">
					{#each Object.entries(app.s.substitutions) as [req, taken] (req)}
						<li>
							<span><strong>{req}</strong> is covered by <strong>{taken}</strong></span>
							<button class="iconbtn" type="button" aria-label="Remove the substitution for {req}" onclick={() => removeSub(req)}><Icon name="x" /></button>
						</li>
					{/each}
				</ul>
			{/if}
			<p class="muted small">Match a course you passed to the required course it stands in for. The planner and the what-if count it as done.</p>
			<div class="subform">
				<label class="field">
					Required course
					<select class="select" bind:value={subReq}>
						<option value="">Choose a required course</option>
						{#each required as r (r.code)}<option value={r.code.toUpperCase().trim()}>{r.code}{r.units ? `, ${unitsText(r.units)}` : ''}</option>{/each}
					</select>
				</label>
				<label class="field">
					Covered by
					<select class="select" bind:value={subTaken}>
						<option value="">Choose a course you passed</option>
						{#each subOptions as c (c.code)}<option value={c.code.toUpperCase().trim()}>{c.code}, {unitsText(c.units)}, {formatGrade(String(c.grade))}</option>{/each}
					</select>
				</label>
				<button class="btn btn-secondary" type="button" disabled={!subReq || !subTaken} onclick={addSub}>Apply substitution</button>
			</div>
		</details>

		<details class="fold">
			<summary><Icon name="chevron" size={16} />Open your grades on another device</summary>
			<p class="small">
				{#if app.s.source}These grades came from {SOURCE[app.s.source]}.{/if}
				They're saved in this browser only.
				{#if wipes}Safari can clear them after a week without a visit, so keep the link.{/if}
			</p>
			<div class="actions pair">
				<button class="btn btn-secondary" type="button" onclick={copyLink}><Icon name="external" />Copy a link to my grades</button>
				<button class="btn btn-secondary" type="button" onclick={toggleQr} aria-expanded={!!qr}>{qr ? 'Hide the QR code' : 'Show a QR code'}</button>
			</div>
			{#if qr}<img class="qr" src={qr} alt="QR code that opens your grades" width="320" height="320" />{/if}
			<p class="small hint" aria-live="polite">
				{#if link === 'failed'}
					Your browser blocked the copy. Save a file instead.
				{:else}
					{link === 'copied' ? 'The link is copied.' : 'The link or the QR code opens your grades on another device, such as your phone.'}
					It holds your grades as of today, so keep it to yourself and make a new one after new grades come out.
				{/if}
			</p>
			<p class="small files">
				<FileButton label="Load a file" {onFile} quiet />
				<button class="textbtn" type="button" onclick={exportBackup}><Icon name="download" />Save a file</button>
			</p>
			<div class="actions">
				{#if extension === 'found'}
					<button class="btn btn-secondary" type="button" onclick={onExtension}><Icon name="plug" />Import from the extension</button>
				{:else}
					<a class="btn btn-secondary" href={resolve('install/')}><Icon name="plug" />Get the extension</a>
				{/if}
			</div>
			<div class="actions danger">
				<button class="btn btn-danger" type="button" onclick={clearAll}><Icon name="trash" />Clear my data</button>
			</div>
		</details>
	</div>
</div>

<style>
	.grades {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.home-summary { display: grid; gap: 16px; }
	@media (min-width: 900px) { .home-summary:has(.home-card) { grid-template-columns: minmax(0, 1fr) minmax(300px, 1fr); align-items: start; } }

	.standing-guide { color: var(--muted); }
	.standing-guide summary { cursor: pointer; color: var(--ink); font-weight: 600; }
	.standing-scale { list-style: none; padding: 0; margin: 12px 0 0; max-width: 620px; border-top: 1px solid var(--border); }
	.standing-scale li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 16px; padding: 8px 0 8px 12px; border-bottom: 1px solid var(--border); border-left: 3px solid var(--border); font-size: 0.9rem; }
	.standing-scale li.current { border-left-color: var(--brand); }
	.standing-scale strong { color: var(--ink); min-width: 170px; }
	.standing-scale .current-label { color: var(--brand); font-weight: 600; }

	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}

	.toggle-action[aria-expanded='true'] {
		border-color: var(--brand);
		color: var(--brand);
		background: var(--brand-tint);
	}

	.seg {
		display: inline-flex;
		padding: 4px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-elevated);
	}

	.seg button {
		min-height: 38px;
		padding: 4px 12px;
		border: 0;
		border-radius: calc(var(--radius-sm) - 2px);
		background: none;
		color: var(--muted);
		font-weight: 600;
		cursor: pointer;
	}

	.seg button[aria-pressed='true'] {
		background: var(--brand);
		color: var(--on-brand);
	}

	.h {
		font-size: 1.1rem;
		margin-bottom: 12px;
	}

	.small {
		font-size: 0.88rem;
	}

	.group {
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-elevated);
		overflow: hidden;
	}

	.group > summary,
	.fold > summary {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 12px;
		min-height: 48px;
		padding: 12px 16px;
		cursor: pointer;
		list-style: none;
	}

	.group > summary::-webkit-details-marker,
	.fold > summary::-webkit-details-marker {
		display: none;
	}

	.group > summary > :global(.icon),
	.fold > summary > :global(.icon) {
		color: var(--muted);
		transform: rotate(-90deg);
		transition: transform var(--transition-fast);
	}

	.group[open] > summary > :global(.icon),
	.fold[open] > summary > :global(.icon) {
		transform: none;
	}

	.group[open] > summary {
		border-bottom: 1px solid var(--border);
	}

	.group h2 {
		font-size: 1.05rem;
	}

	.ggwa {
		margin-left: auto;
		font-size: 0.88rem;
		font-weight: 600;
		color: var(--body);
		font-variant-numeric: tabular-nums;
	}

	.badge {
		padding: 4px 12px;
		border: 1px solid var(--ok-line);
		border-radius: var(--radius-pill);
		background: var(--ok-tint);
		color: var(--ok);
		font-size: 0.8125rem;
		font-weight: 700;
	}

	.group ul {
		list-style: none;
		padding: 0;
	}

	.group li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 12px 16px;
		min-height: 52px;
	}

	.group li + li {
		border-top: 1px solid var(--border);
	}

	.group li.out .info {
		opacity: 0.55;
		text-decoration: line-through;
	}

	.info {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.code {
		font-weight: 700;
		color: var(--ink);
	}

	.title {
		font-size: 0.82rem;
		color: var(--muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.right {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: 0 0 auto;
	}

	.units {
		font-size: 0.8125rem;
		font-weight: 600;
		padding: 4px 8px;
		border-radius: var(--radius-pill);
		background: var(--brand-tint);
		color: var(--body);
	}

	.grade {
		display: inline-flex;
		align-items: center;
		justify-content: flex-end;
		gap: 4px;
		min-width: 3.6em;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}

	.grade.excellent,
	.grade.satisfactory {
		color: var(--ok);
	}

	.grade.failed {
		color: var(--bad);
	}

	.grade.other {
		color: var(--warn);
	}

	.grade.none {
		font-weight: 500;
		color: var(--muted);
	}

	.excl {
		min-height: 32px;
		padding: 4px 12px;
		border: 1px solid var(--border-input);
		border-radius: var(--radius-pill);
		background: var(--bg-card);
		color: var(--muted);
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}

	.excl[aria-pressed='true'] {
		border-color: var(--warn);
		color: var(--warn);
	}

	.iconbtn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 40px;
		height: 40px;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-card);
		color: var(--body);
		cursor: pointer;
	}

	.saved {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--ok);
	}

	.mini {
		min-height: 40px;
		width: auto;
		padding: 4px 34px 4px 8px;
	}

	.term-edit {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding: 0 0 12px;
		border-bottom: 1px solid var(--border);
	}

	.removal {
		align-self: flex-start;
		min-height: 40px;
		width: auto;
		max-width: 100%;
		margin-top: 4px;
		padding: 4px 34px 4px 8px;
		font-size: 0.82rem;
	}

	.subform {
		display: grid;
		gap: 12px;
		margin-top: 12px;
	}

	.folds {
		padding-block: 0;
	}

	.fold + .fold {
		border-top: 1px solid var(--border);
	}

	.fold > summary {
		padding-inline: 0;
		font-weight: 650;
		color: var(--ink);
	}

	.fold[open] {
		padding-bottom: 16px;
	}

	.fold p {
		margin: 0;
	}

	.subs {
		list-style: none;
		padding: 0;
		margin-top: 12px;
	}

	.subs li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 8px 0;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 12px;
	}

	.actions.pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		max-width: 30rem;
	}

	.fold .hint {
		margin-top: 8px;
	}

	.qr {
		display: block;
		width: min(100%, 30rem);
		height: auto;
		margin-top: 12px;
		border-radius: var(--radius-md, 8px);
	}

	.files {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
	}

	.actions.danger {
		margin-top: 16px;
		padding-top: 16px;
		border-top: 1px solid var(--border);
	}

	@media (max-width: 999px) {
		.actions:not(.pair) {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.group > summary > :global(.icon),
		.fold > summary > :global(.icon) {
			transition: none;
		}
	}

	@media (max-width: 719px) {
		.title {
			display: -webkit-box;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			-webkit-box-orient: vertical;
			white-space: normal;
		}

		.group li:has(.excl):not(:has(.mini)) {
			display: grid;
			grid-template: 'info units grade' 'info excl excl' / minmax(0, 1fr) auto auto;
			gap: 4px 8px;
		}

		.group li:has(.excl):not(:has(.mini)) .right {
			display: contents;
		}

		.info {
			grid-area: info;
		}

		.units {
			grid-area: units;
			align-self: center;
		}

		.grade {
			grid-area: grade;
		}

		.excl {
			grid-area: excl;
			justify-self: end;
		}

		.group li:has(.mini) {
			flex-wrap: wrap;
			row-gap: 8px;
		}

		.group li:has(.mini) .info {
			flex: 1 1 100%;
		}

		.group li:has(.mini) .right {
			flex: 1 1 100%;
		}

		.group li:has(.mini) .right label {
			flex: 1 1 auto;
			min-width: 0;
		}

		.group li:has(.mini) .mini {
			width: 100%;
		}

		.group li:has(.mini) :is(.excl, .units) {
			flex: none;
			white-space: nowrap;
		}
	}

	@media (min-width: 720px) {
		.group li {
			min-height: 44px;
		}

		.info {
			flex-direction: row;
			flex-wrap: wrap;
			align-items: baseline;
			column-gap: 12px;
		}

		.code {
			flex: 0 0 6.5em;
		}

		.title {
			flex: 1 1 0;
			font-size: 0.92rem;
		}

		.subform {
			grid-template-columns: 1fr 1fr auto;
			align-items: end;
		}
	}
</style>
