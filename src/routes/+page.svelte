<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { app, STORAGE_KEY } from '#lib/app.svelte.ts';
	import { getExtensionGrades, probeExtension, saveExtensionPlan, type ExtensionError } from '#lib/bridge.ts';
	import { unpackHash } from '#lib/link.ts';
	import { UPLB_PROGRAMS } from '#lib/curriculum.ts';
	import { makeBackup, parseBackup, parseImport } from '#lib/importers.ts';
	import { absLabel, applyTakeCourses } from '#lib/planner.ts';
	import Seo from '#lib/components/Seo.svelte';
	import EnlistmentDates from '#lib/components/EnlistmentDates.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import PlannerNotice from '#lib/components/PlannerNotice.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Welcome from '#lib/components/Welcome.svelte';
	import GradesTab from '#lib/components/GradesTab.svelte';
	import WhatIfTab from '#lib/components/WhatIfTab.svelte';
	import Planner from '#lib/components/Planner.svelte';
	import Wrapped from '#lib/components/Wrapped.svelte';
	import ProgramPrompt from '#lib/components/ProgramPrompt.svelte';
	import QuickGwa from '#lib/components/QuickGwa.svelte';

	const TABS = [
		{ id: 'grades', label: 'Grades' },
		{ id: 'whatif', label: 'Target' },
		{ id: 'planner', label: 'Planner' },
		{ id: 'wrapped', label: 'Wrapped' }
	] as const;
	type Tab = (typeof TABS)[number]['id'];

	let tab = $state<Tab>('grades');
	/** checking, found (the extension answered with grades), empty (answered, nothing captured yet) or missing. */
	let extension = $state<'checking' | 'found' | 'empty' | 'missing'>('checking');
	let extensionFetchedAt = $state<number | null>(null);
	let extensionError = $state<ExtensionError | null>(null);
	let syncBannerDismissed = $state(false);
	let message = $state<{ text: string; tone: 'ok' | 'bad'; change?: boolean } | null>(null);
	let probing = false;
	let previousImport = $state<string | null>(null);

	const showExtensionSyncBanner = $derived(
		!syncBannerDismissed &&
			extension === 'found' &&
			app.shared == null &&
			app.hasData &&
			(app.s.source !== 'extension' ||
				(app.s.handEdited && extensionFetchedAt != null && extensionFetchedAt !== app.s.fetchedAt))
	);

	$effect(() => {
		if (app.hasData) window.va?.('pageview', { path: `/tab/${tab}/` });
	});

	function readHash() {
		const h = location.hash.slice(1);
		if (h === 'target') tab = 'whatif';
		else if (TABS.some((t) => t.id === h)) tab = h as Tab;
		else if (h.startsWith('d=')) fromLink();
	}

	async function fromLink() {
		const hash = location.hash;
		history.replaceState(history.state, '', location.pathname + location.search + '#grades'); // the grades leave the address bar
		const text = await unpackHash(hash).catch(() => null);
		if (text == null) {
			message = { text: "GradeSim can't read that link, so nothing changed. Copy a new one on the device that has your grades.", tone: 'bad' };
			return;
		}
		const r = parseImport(text);
		if (r.kind === 'plan') {
			app.viewPlan(r.plan);
			setTab('planner');
			return;
		}
		if (app.hasData && !confirm('This link holds grades. Replace the grades saved in this browser with them?')) return;
		fromText(text, 'your link', true);
	}

	function setTab(id: Tab) {
		tab = id;
		history.replaceState(history.state, '', `#${id}`);
	}

	function pickTab(id: Tab) {
		message = null;
		setTab(id);
		void tick().then(() => document.getElementById(`panel-${id}`)?.focus());
	}

	function onTabKey(e: KeyboardEvent, i: number) {
		const n = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
		if (!n && e.key !== 'Home' && e.key !== 'End') return;
		e.preventDefault();
		const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : (i + n + TABS.length) % TABS.length;
		pickTab(TABS[next].id);
		tick().then(() => document.getElementById(`tab-${TABS[next].id}`)?.focus());
	}

	onMount(() => {
		app.load();
		if (app.hasData) semesterOpen = false;
		try { previousImport = localStorage.getItem('gradesim:before-import'); } catch { /* storage unavailable */ }
		document.documentElement.dataset.appReady = ''; // hydrated; e2e waits on this
		readHash();
		// ?program=BSCHEM from the curricula page picks the program. ?from=extension and
		// ?whatif=CMSC 21 come from the extension's popup. Then the URL is tidied.
		const url = new URL(location.href);
		const program = url.searchParams.get('program');
		const fromPopup = url.searchParams.get('from') === 'extension';
		const failed = url.searchParams.get('whatif');
		const failedCode = failed?.toUpperCase().replace(/\s+/g, ' ').trim();
		const take = url.searchParams.get('take');
		const term = Number(url.searchParams.get('term'));
		if (take && Number.isInteger(term) && term >= 1000 && term <= 9999) {
			const { codes, abs, customCourseStatus, plannerPins } = applyTakeCourses(
				take.split(','),
				term,
				app.s.selectedProgram,
				app.s
			);
			Object.assign(app.s, { customCourseStatus, plannerPins });
			tab = 'planner';
			message = codes.length
				? { text: `Room TBA put ${codes.join(', ')} in ${absLabel(abs)}.`, tone: 'ok' }
				: { text: "None of the courses from Room TBA are on your checklist, so nothing changed.", tone: 'bad' };
		}
		if (program && UPLB_PROGRAMS[program]?.available) {
			app.selectProgram(program);
			app.blank = true;
		} else if (!app.hasData && tab === 'planner' && !fromPopup) app.blank = true;
		if (failedCode && UPLB_PROGRAMS[app.s.selectedProgram]?.majorCourses.some((c) => c.code === failedCode)) app.whatif = { code: failedCode, mode: 'fail' };
		if (url.search) {
			['program', 'from', 'whatif', 'take', 'term'].forEach((k) => url.searchParams.delete(k));
			history.replaceState(history.state, '', url.pathname + url.search + url.hash);
		}
		const checkExtension = async (opts: { fromPopup?: boolean; autoLoad?: boolean } = {}) => {
			if (probing) return;
			probing = true;
			try {
				const r = await probeExtension();
				extension = r ? (r.hasGrades ? 'found' : 'empty') : 'missing';
				extensionFetchedAt = r?.fetchedAt ?? null;
				extensionError = r?.lastError ?? null;
				const s = app.s;
				if (!app.hasData) {
					if (r?.hasGrades && app.shared == null && opts.fromPopup) {
						app.blank = false;
						await fromExtension();
					} else if (opts.fromPopup && tab === 'planner') {
						app.blank = true;
					}
					return;
				}
				if (!r?.hasGrades || !r.fetchedAt || s.source !== 'extension' || !s.fetchedAt || r.fetchedAt === s.fetchedAt) return;
				syncBannerDismissed = false;
			} finally {
				probing = false;
			}
		};

		checkExtension({ fromPopup, autoLoad: !app.blank });

		const onReturn = () => {
			if (document.visibilityState === 'hidden') return;
			checkExtension({ autoLoad: !app.blank });
		};
		const onStorage = (e: StorageEvent) => {
			if (e.key === STORAGE_KEY) app.syncFromStorage(e.newValue);
		};
		window.addEventListener('focus', onReturn);
		window.addEventListener('storage', onStorage);
		document.addEventListener('visibilitychange', onReturn);
		return () => {
			window.removeEventListener('focus', onReturn);
			window.removeEventListener('storage', onStorage);
			document.removeEventListener('visibilitychange', onReturn);
		};
	});

	// Save on every change once the saved state has been read.
	$effect(() => {
		if (!app.ready) return;
		JSON.stringify(app.s);
		app.persist();
	});

	let sentPlan = '';
	// A program, track or specialization changed here goes back to the extension the grades came from.
	$effect(() => {
		const s = app.s;
		if (!app.ready || extension !== 'found' || s.source !== 'extension' || !s.programPicked || app.shared != null) return;
		const patch = {
			selectedProgram: s.selectedProgram,
			...(s.track ? { selectedTracks: { [s.selectedProgram]: s.track } } : {}),
			selectedSpecializations: s.selectedSpecializations
		};
		const json = JSON.stringify(patch);
		if (sentPlan && json !== sentPlan) void saveExtensionPlan(patch);
		sentPlan = json;
	});

	async function retryExtension() {
		extension = 'checking';
		const r = await probeExtension();
		extension = r ? (r.hasGrades ? 'found' : 'empty') : 'missing';
		extensionFetchedAt = r?.fetchedAt ?? null;
		extensionError = r?.lastError ?? null;
		if (r?.hasGrades) await fromExtension();
	}

	async function fromExtension() {
		const reply = await getExtensionGrades();
		if (!reply) {
			message = { text: "The extension didn't answer, so nothing changed. Reload this page and try again.", tone: 'bad' };
			return;
		}
		const r = parseBackup(reply);
		if (typeof r === 'string') {
			message = { text: r, tone: 'bad' };
			return;
		}
		if (!prepareReplacement()) return;
		app.blank = false;
		app.applyGrades(r, 'extension');
		semesterOpen = false;
		importOpen = false;
		syncBannerDismissed = true;
		message = imported('the extension');

	}

	function imported(from: string) {
		const n = app.courses.length;
		return app.needsProgram
			? { text: `Imported ${n} courses from ${from}.`, tone: 'ok' as const }
			: { text: `Imported ${n} courses as`, tone: 'ok' as const, change: true };
	}

	function prepareReplacement() {
		if (!app.hasData) return true;
		if (!confirm('Replace the grades saved here with this import? You can restore your previous grades after importing.')) return false;
		const backup = JSON.stringify(makeBackup(app.s));
		try { localStorage.setItem('gradesim:before-import', backup); } catch {
			message = { text: "GradeSim couldn't save a recovery copy. Export your grades before importing.", tone: 'bad' };
			return false;
		}
		previousImport = backup;
		return true;
	}

	const fromFile = async (file: File) => fromText(await file.text(), file.name);

	function fromText(text: string, name: string, approved = false) {
		const result = parseImport(text);
		if (result.kind === 'error') {
			message = { text: result.message, tone: 'bad' };
			return;
		}
		if (result.kind === 'grades') {
			if (!approved && !prepareReplacement()) return;
			app.applyGrades(result.patch, 'file');
			semesterOpen = false;
			importOpen = false;
			message = imported(name);

			return;
		}
		const plan = result.plan;
		if (plan.program !== app.s.selectedProgram && app.hasData) {
			const name = UPLB_PROGRAMS[plan.program].name;
			if (!confirm(`This plan is for ${name}. Switch to ${name} and load it? Your current planner marks and moves are replaced.`)) return;
		}
		app.applyPlan(plan);
		const saved = new Date(plan.savedAt);
		message = {
			text: `Loaded the plan saved ${Number.isNaN(saved.getTime()) ? 'earlier' : saved.toLocaleDateString('en-CA')}.${app.hasData ? '' : ' Add your grades so passed courses count.'}`,
			tone: 'ok'
		};
		if (app.hasData) setTab('planner');
	}
	const HOME_FAQ = [
		{
			q: 'How is UP GWA computed?',
			a: 'GWA is the unit-weighted average of your numeric grades: sum of (Grade × Units) divided by total credited academic units. It works for all UP campuses (UPD, UPLB, UPM, UPV, UPB, UPC, UPMin, and UPOU). PE, HK, NSTP, and non-numeric grades (S, U, INC, DRP, P) are excluded from the GWA.'
		},
		{
			q: 'What GWA do I need for University Scholar, College Scholar, or Honor Roll?',
			a: 'University Scholar requires a semestral GWA of 1.4500 or better, College Scholar requires 1.7500 or better, and Honor Roll requires 2.0000 or better, with no 4.00, 5.00, or INC. Scholar recognition also requires at least 15 academic units.'
		},
		{
			q: 'What GWA do I need for Summa, Magna, and Cum Laude at UP?',
			a: 'Summa Cum Laude is 1.2000 or better, Magna Cum Laude is 1.4500 or better, and Cum Laude is 1.7500 or better, provided you met the regular load requirement in every sem or held an underload permit.'
		},
		{
			q: 'Does Elbi GradeSim upload or store my grades on a server?',
			a: 'No. Your grades stay in your browser local storage. There are no accounts, no tracking of grade data, and nothing is sent to a server.'
		},
		{
			q: 'Which features work for all UP campuses, and which are built for UPLB?',
			a: 'The semestral and overall GWA calculator, PE/HK/NSTP exclusion, University and College Scholar checks, Latin honors targets, and Wrapped cards work for students across all UP campuses. One-click AMIS grade import (via the browser extension or phone bookmark) and degree-program checklists with the prerequisite course planner are built for UPLB.'
		}
	] as const;

	const HOME_OG_TITLE = 'Elbi GradeSim | UP GWA calculator and UPLB course planner';
	const HOME_OG_DESCRIPTION =
		'Compute semestral and overall UP GWA for any UP campus. Check Latin honors targets or plan UPLB courses in your browser.';
	const HOME_TITLE = 'UP GWA Calculator & UPLB Course Planner | Semestral, Overall & Latin Honors | Elbi GradeSim';
	const HOME_DESCRIPTION =
		'Free UP GWA calculator for semestral and overall GWA across UPD, UPLB, UPM, UPV, UPB, UPC, UPMin, and UPOU. Check University Scholar (1.45), College Scholar (1.75), Summa, Magna, and Cum Laude targets, import UPLB AMIS grades, and use the UPLB course planner, curriculum checklists, and shifting calculator.';
	const HOME_KEYWORDS =
		'UP GWA calculator, UPLB GWA calculator, UP semestral GWA calculator, overall GWA calculator UP, UPD, UPLB, UPM, UPV, UPB, UPC, UPMin, UPOU, University Scholar 1.45, College Scholar 1.75, Summa Cum Laude, Magna Cum Laude, Cum Laude, Latin honors calculator, UPLB AMIS grade importer, UPLB course planner, UPLB shifting calculator, UPLB curriculum checklists';

	const HOME_SCHEMA = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Organization',
				'@id': 'https://www.uplb.tools/#org',
				name: 'UPLB Tools',
				url: 'https://www.uplb.tools/'
			},
			{
				'@type': 'WebSite',
				'@id': 'https://gradesim.uplb.tools/#website',
				url: 'https://gradesim.uplb.tools/',
				name: 'Elbi GradeSim',
				alternateName: ['UP GWA Calculator', 'UPLB GWA Calculator', 'UP Semestral GWA Calculator', 'GradeSim'],
				description: HOME_DESCRIPTION,
				inLanguage: 'en-PH',
				publisher: { '@id': 'https://www.uplb.tools/#org' }
			},
			{
				'@type': ['WebApplication', 'SoftwareApplication'],
				'@id': 'https://gradesim.uplb.tools/#app',
				name: 'Elbi GradeSim — UP GWA Calculator & UPLB Course Planner',
				alternateName: ['UP GWA Calculator', 'UPLB GWA Calculator', 'UP Semestral GWA Calculator'],
				url: 'https://gradesim.uplb.tools/',
				description: HOME_DESCRIPTION,
				keywords: HOME_KEYWORDS,
				applicationCategory: 'EducationalApplication',
				operatingSystem: 'Any',
				browserRequirements: 'Requires JavaScript',
				inLanguage: 'en-PH',
				isAccessibleForFree: true,
				audience: { '@type': 'EducationalAudience', educationalRole: 'student' },
				featureList: [
					'Instant UP semestral and overall GWA calculator for UPD, UPLB, UPM, UPV, UPB, UPC, UPMin, and UPOU',
					'Automatic PE, HK, and NSTP exclusion from GWA',
					'University Scholar (1.45), College Scholar (1.75), and Honor Roll standing check',
					'Latin honors calculator for Summa Cum Laude, Magna Cum Laude, and Cum Laude targets',
					'One-click UPLB AMIS grade importer via browser extension',
					'UPLB course planner, curriculum checklists, and UPLB shifting calculator'
				],
				offers: { '@type': 'Offer', price: '0', priceCurrency: 'PHP' },
				publisher: { '@id': 'https://www.uplb.tools/#org' }
			},
			{
				'@type': 'FAQPage',
				'@id': 'https://gradesim.uplb.tools/#faq',
				mainEntity: HOME_FAQ.map((item) => ({
					'@type': 'Question',
					name: item.q,
					acceptedAnswer: {
						'@type': 'Answer',
						text: item.a
					}
				}))
			}
		]
	};

	let semesterOpen = $state(true);
	let importOpen = $state(false);
	let lastSaved = $state('');
	let semesterDetails: HTMLDetailsElement | undefined = $state();
	let importDetails: HTMLDetailsElement | undefined = $state();
	async function onSemesterSaved() {
		await tick();
		const receipt = semesterDetails?.querySelector<HTMLElement>('.receipt');
		receipt?.focus({ preventScroll: true });
		receipt?.scrollIntoView({ block: 'nearest' });
	}
	async function toggleSemester() {
		semesterOpen = !semesterOpen;
		if (semesterOpen) {
			importOpen = false;
			await tick();
			semesterDetails?.scrollIntoView({ block: 'nearest' });
			semesterDetails?.querySelector<HTMLElement>('select, input, button')?.focus({ preventScroll: true });
		}
	}
	async function toggleImport() {
		importOpen = !importOpen;
		if (importOpen) {
			semesterOpen = false;
			await tick();
			importDetails?.scrollIntoView({ block: 'nearest' });
			importDetails?.querySelector<HTMLElement>('button, a[href], input')?.focus({ preventScroll: true });
		}
	}
	async function openImportOnGrades() {
		pickTab('grades');
		importOpen = true;
		await tick();
		if (importDetails) {
			importDetails.open = true;
			importDetails.querySelector('summary')?.focus();
		}
	}
</script>

<svelte:window onhashchange={readHash} />

<Seo
	title={HOME_TITLE}
	description={HOME_DESCRIPTION}
	ogTitle={HOME_OG_TITLE}
	ogDescription={HOME_OG_DESCRIPTION}
	keywords={HOME_KEYWORDS}
	path="/"
	imageAlt="Elbi GradeSim preview showing UP GWA calculator and UPLB graduation planner"
	jsonLd={HOME_SCHEMA}
/>

{#if message}
	<div
		class="wrap flash"
		{@attach (el) => {
			void message; // reruns for each new message
			el.scrollIntoView({ block: 'nearest' });
		}}
	>
		<Notice tone={message.tone} live>
			{message.text}
			{#if message.change}
				<button class="textbtn change" type="button" aria-label="Change program, now {app.program.name}" onclick={() => document.getElementById('header-program')?.focus()}>{app.program.code}<Icon name="pencil" size={14} /></button>
			{/if}
			{#snippet action()}
				<button class="textbtn close" type="button" aria-label="Dismiss" onclick={() => (message = null)}><Icon name="x" /></button>
			{/snippet}
		</Notice>
	</div>
{/if}

<div class="dash" class:welcome-pending={!app.ready}>
	<div class="wrap">
		<h1 class="app-title">{app.hasData ? 'Your grades and plans' : 'UP GWA calculator & UPLB course planner'}</h1>
		{#if tab === 'grades' || tab === 'planner'}<EnlistmentDates />{/if}
		<div class="tabs" role="tablist" aria-label="GradeSim sections">
			{#each TABS as t, i (t.id)}
				<button id="tab-{t.id}" role="tab" type="button" aria-selected={tab === t.id} aria-controls="panel-{t.id}" tabindex={tab === t.id ? 0 : -1} onclick={() => pickTab(t.id)} onkeydown={(e) => onTabKey(e, i)}>{t.label}</button>
			{/each}
		</div>
		{#if showExtensionSyncBanner}
			<Notice tone="info">AMIS grades are available in your extension. Importing replaces the grades saved here.
				{#snippet action()}<button class="btn btn-secondary" type="button" onclick={fromExtension}>Review AMIS import</button>{/snippet}
			</Notice>
		{/if}
		<div id="panel-grades" role="tabpanel" aria-labelledby="tab-grades" tabindex="-1" hidden={tab !== 'grades'}>
			{#snippet semesterPanel()}
				<details class="semester-entry" class:in-dashboard={app.hasData} bind:this={semesterDetails} bind:open={semesterOpen}>
					<summary><Icon name="chevron" size={16} />{app.hasData ? 'Add a semester' : 'Calculate a semester GWA'}</summary>
					<QuickGwa bind:saved={lastSaved} onSaved={onSemesterSaved} />
				</details>
			{/snippet}
			{#snippet importPanel()}
				<details class="import-entry" class:in-dashboard={app.hasData} bind:this={importDetails} bind:open={importOpen}>
					<summary><Icon name="chevron" size={16} />Import grades</summary>
					{#if extensionFetchedAt}<p>AMIS last read {new Date(extensionFetchedAt).toLocaleString()}.</p>{/if}
					{#if previousImport}<button class="textbtn" type="button" onclick={() => { if (confirm('Restore the grades from before your last import?')) fromText(previousImport!, 'your recovery copy', true); }}>Restore grades from before import</button>{/if}
					<Welcome {extension} {extensionError} onExtension={fromExtension} onRetryExtension={retryExtension} onFile={fromFile} />
				</details>
			{/snippet}
			{#if app.hasData}
				<GradesTab
					{extension}
					onExtension={fromExtension}
					onFile={fromFile}
					{semesterOpen}
					{importOpen}
					onToggleSemester={toggleSemester}
					onToggleImport={toggleImport}
					{semesterPanel}
					{importPanel}
				/>
			{:else}
				{@render importPanel()}
				{@render semesterPanel()}
			{/if}
		</div>
		{#if tab !== 'grades'}
			<div id="panel-{tab}" role="tabpanel" aria-labelledby="tab-{tab}" tabindex="-1">
				{#if tab === 'planner'}
					<PlannerNotice />
					{#if app.shared != null}<p>This shared plan isn't saved in this browser. <button class="textbtn" type="button" onclick={() => { app.closeShared(); setTab('grades'); }}>Close it</button></p>{/if}
					{#if app.needsProgram}<ProgramPrompt />{:else}<Planner />{/if}
				{:else if !app.hasData}
					<section class="empty-feature">
						<h2>{tab === 'whatif' ? 'Set a GWA target' : 'Make a Wrapped card'}</h2>
						<p>{tab === 'whatif' ? 'Target needs your current academic grades and a chosen program to calculate the average needed on your remaining units.' : 'Save or import a semester of grades to make your card.'}</p>
						<div class="empty-actions">
							<button class="btn btn-primary" type="button" onclick={() => pickTab('grades')}>Enter grades</button>
							<button class="btn btn-secondary" type="button" onclick={openImportOnGrades}>Import grades</button>
						</div>
					</section>
				{:else if tab === 'wrapped'}<Wrapped />
				{:else if app.needsProgram}<ProgramPrompt />
				{:else}<WhatIfTab />{/if}
			</div>
		{/if}

		<section class="faq" aria-labelledby="faq-title">
			<h2 id="faq-title">UP GWA &amp; honors guide</h2>
			<div class="faq-list">
				{#each HOME_FAQ as item, idx (item.q)}
					<details open={idx === 0}>
						<summary><Icon name="chevron" size={16} />{item.q}</summary>
						<p>{item.a}</p>
					</details>
				{/each}
			</div>
		</section>
	</div>
</div>

<style>
	.app-title { font-size: clamp(1.2rem, 3vw, 1.7rem); margin-bottom: 16px; }
	.semester-entry, .import-entry { margin: 12px 0; }
	.semester-entry > summary, .import-entry > summary { display: flex; align-items: center; gap: 8px; min-height: 44px; cursor: pointer; font-weight: 650; padding: 8px 0; list-style: none; }
	.import-entry:not(.in-dashboard) { margin: 0 0 12px; padding: 0 16px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-elevated); }
	.import-entry:not(.in-dashboard)[open] { padding-bottom: 12px; }
	.semester-entry.in-dashboard:not([open]), .import-entry.in-dashboard:not([open]) { display: none; }
	.semester-entry.in-dashboard > summary, .import-entry.in-dashboard > summary { display: none; }
	.semester-entry.in-dashboard[open], .import-entry.in-dashboard[open] { margin: 0; }
	.semester-entry.in-dashboard :global(.quick-wrap) { max-width: 44rem; }
	.import-entry.in-dashboard[open] { padding: 4px 16px 12px; border: 1px solid var(--border); border-radius: var(--radius-md); background: var(--bg-elevated); }
	.empty-feature { display: grid; justify-items: start; gap: 16px; max-width: 44rem; padding: 24px 0; }
	.empty-actions { display: flex; flex-wrap: wrap; gap: 12px; }
	.faq { margin: 32px 0 24px; max-width: 48rem; }
	.faq h2 { font-size: 1.1rem; margin-bottom: 12px; }
	.faq-list details { border-top: 1px solid var(--border); padding: 4px 0; }
	.faq-list summary { display: flex; align-items: center; gap: 8px; min-height: 44px; cursor: pointer; font-weight: 600; padding: 8px 0; list-style: none; }
	.semester-entry > summary::-webkit-details-marker,
	.import-entry > summary::-webkit-details-marker,
	.faq-list summary::-webkit-details-marker { display: none; }
	.semester-entry > summary > :global(.icon),
	.import-entry > summary > :global(.icon),
	.faq-list summary > :global(.icon) { flex-shrink: 0; color: var(--muted); transform: rotate(-90deg); transition: transform var(--transition-fast); }
	.semester-entry[open] > summary > :global(.icon),
	.import-entry[open] > summary > :global(.icon),
	.faq-list details[open] > summary > :global(.icon) { transform: none; }
	@media (prefers-reduced-motion: reduce) {
		.semester-entry > summary > :global(.icon),
		.import-entry > summary > :global(.icon),
		.faq-list summary > :global(.icon) { transition: none; }
	}
	.faq-list p { margin: 4px 0 12px; }
	.flash {
		scroll-margin-top: 76px;
		margin-top: 12px;
	}

	.flash :global(.notice) {
		align-items: center;
	}

	.change {
		display: inline-flex;
		min-height: 0;
		padding: 0 2px;
		vertical-align: baseline;
		white-space: nowrap;
	}






	.dash {
		padding: 16px 0 24px;
	}

	.tabs {
		display: flex;
		gap: 4px;
		margin: 16px 0 20px;
		border-bottom: 1px solid var(--border);
		overflow-x: auto;
	}

	.tabs button {
		flex: 0 0 auto;
		min-height: 44px;
		padding: 8px 16px;
		border: 0;
		border-bottom: 3px solid transparent;
		background: none;
		color: var(--muted);
		font-weight: 600;
		cursor: pointer;
	}

	.tabs button[aria-selected='true'] {
		color: var(--ink);
		border-bottom-color: var(--brand);
	}

	.tabs button:hover {
		color: var(--ink);
	}

	@media (max-width: 479px) {
		.tabs button {
			flex: 1 1 auto;
			padding: 8px 4px;
		}
	}


</style>
