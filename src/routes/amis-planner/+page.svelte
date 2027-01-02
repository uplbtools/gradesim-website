<script lang="ts">
	import { onMount } from 'svelte';
	import { app } from '#lib/app.svelte.ts';
	import { getExtensionGrades, probeExtension, saveExtensionPlan, type ExtensionPlanPatch } from '#lib/bridge.ts';
	import { programsByCollege, UPLB_PROGRAMS } from '#lib/curriculum.ts';
	import { parseBackup } from '#lib/importers.ts';
	import { absLabel, absOfAmisTerm, applyTakeCourses, roomTbaLink } from '#lib/planner.ts';
	import Notice from '#lib/components/Notice.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import Planner from '#lib/components/Planner.svelte';
	import PlannerNotice from '#lib/components/PlannerNotice.svelte';

	const AMIS_ORIGIN = 'https://amis.uplb.edu.ph';
	const groups = programsByCollege();

	let message = $state<{ text: string; tone: 'info' | 'ok' | 'bad' } | null>(null);
	let connectedToExtension = $state(false);
	let hydrated = $state(false);
	let lastSavedPlanJson = '';

	function buildPlanPatch(): ExtensionPlanPatch {
		return {
			...(app.s.programPicked ? { selectedProgram: app.s.selectedProgram } : {}),
			...(app.s.track ? { selectedTracks: { [app.s.selectedProgram]: app.s.track } } : {}),
			selectedSpecializations: app.s.selectedSpecializations,
			customCourseStatus: app.s.customCourseStatus,
			plannerPins: app.s.plannerPins,
			plannerPetitions: app.s.plannerPetitions,
			plannerOptions: app.s.plannerOptions
		};
	}

	function applyIncomingTake(rawCodes: string[], term: number) {
		const { codes, abs, customCourseStatus, plannerPins } = applyTakeCourses(
			rawCodes,
			term,
			app.s.selectedProgram,
			app.s
		);
		app.s.customCourseStatus = customCourseStatus;
		app.s.plannerPins = plannerPins;
		message = codes.length
			? { text: `Room TBA put ${codes.join(', ')} in ${absLabel(abs)}.`, tone: 'ok' }
			: { text: "None of the courses from Room TBA are on your checklist, so nothing changed.", tone: 'bad' };
	}

	function handleRoomTba({ term, codes, program }: { term: number; codes: string[]; program: string }) {
		if (window.parent !== window) {
			window.parent.postMessage({ type: 'GRADESIM_OPEN_ROOM_TBA', term, codes, program }, AMIS_ORIGIN);
			return;
		}
		window.open(roomTbaLink(absOfAmisTerm(term), codes, program), '_blank', 'noopener,noreferrer');
	}

	onMount(() => {
		let destroyed = false;
		app.load();

		const url = new URL(location.href);
		const initialTake = url.searchParams.get('take');
		const initialTerm = Number(url.searchParams.get('term'));
		const initialProgram = url.searchParams.get('program');
		if (initialProgram && UPLB_PROGRAMS[initialProgram]?.available && !app.hasData) {
			app.selectProgram(initialProgram);
		}
		if (url.search) {
			['take', 'term', 'program'].forEach((k) => url.searchParams.delete(k));
			history.replaceState(history.state, '', url.pathname + url.search + url.hash);
		}

		const onMessage = (event: MessageEvent) => {
			if (event.origin !== AMIS_ORIGIN || event.source !== window.parent) return;
			const data = event.data as { type?: unknown; term?: unknown; codes?: unknown } | null;
			if (!data || data.type !== 'GRADESIM_TAKE_COURSES') return;
			if (typeof data.term !== 'number' || !Number.isInteger(data.term) || data.term <= 0 || !Array.isArray(data.codes)) return;
			const codes = data.codes.filter((c): c is string => typeof c === 'string' && c.trim().length > 0);
			if (codes.length) applyIncomingTake(codes, data.term);
		};

		void (async () => {
			const r = await probeExtension();
			if (destroyed) return;
			if (r) connectedToExtension = true;

			if (r?.hasGrades) {
				const reply = await getExtensionGrades();
				if (destroyed) return;
				const patch = reply ? parseBackup(reply) : null;
				if (patch && typeof patch !== 'string') {
					app.blank = false;
					app.applyGrades(patch, 'extension');
				}
			}

			if (!app.hasData) {
				app.blank = true;
				if (!message) {
					message = {
						text: 'No AMIS grades found yet. Open the GradeSim extension popup and click Refresh, or pick your degree program to plan from a blank checklist.',
						tone: 'info'
					};
				}
			}

			if (initialTake && Number.isInteger(initialTerm) && initialTerm > 0) {
				applyIncomingTake(initialTake.split(','), initialTerm);
			}

			lastSavedPlanJson = JSON.stringify(buildPlanPatch());
			hydrated = true;
			window.addEventListener('message', onMessage);
			if (window.parent !== window) {
				window.parent.postMessage({ type: 'GRADESIM_PLANNER_READY' }, AMIS_ORIGIN);
			}
		})();

		return () => {
			destroyed = true;
			window.removeEventListener('message', onMessage);
		};
	});

	$effect(() => {
		if (!app.ready) return;
		JSON.stringify(app.s);
		app.persist();
		if (!hydrated || !connectedToExtension || app.shared != null) return;
		const patch = buildPlanPatch();
		const json = JSON.stringify(patch);
		if (json === lastSavedPlanJson) return;
		const timer = setTimeout(() => {
			void saveExtensionPlan(patch).then((ok) => {
				if (ok) lastSavedPlanJson = json;
			});
		}, 400);
		return () => clearTimeout(timer);
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex,nofollow" />
	<title>GradeSim Course Planner in AMIS</title>
</svelte:head>

<div class="amis-embed wrap">
	{#if message}
		<div class="flash">
			<Notice tone={message.tone} live>
				{message.text}
				{#snippet action()}
					<button class="textbtn close" type="button" aria-label="Dismiss" onclick={() => (message = null)}><Icon name="x" /></button>
				{/snippet}
			</Notice>
		</div>
	{/if}

	<PlannerNotice />
	{#if app.ready}
		<label class="program">
			<span>Degree program</span>
			<select class="select" value={app.s.selectedProgram} onchange={(e) => app.selectProgram(e.currentTarget.value)}>
				{#each groups as g (g.college)}
					<optgroup label={g.name}>
						{#each g.programs as p (p.code)}
							<option value={p.code} disabled={!p.available}>{p.available ? p.name : `${p.name}, coming soon`}</option>
						{/each}
					</optgroup>
				{/each}
			</select>
		</label>
		<Planner embedded={true} onRoomTba={handleRoomTba} />
	{:else}
		<p class="embed-loading" role="status">Loading your course planner…</p>
	{/if}
</div>

<style>
	.amis-embed {
		padding: 0.75rem 1rem 1.5rem;
	}

	.flash {
		margin-bottom: 0.75rem;
	}

	.flash :global(.notice) {
		align-items: center;
	}


	.program {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 10px;
		margin-bottom: 0.75rem;
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--muted);
	}

	.program .select {
		width: auto;
		max-width: 100%;
	}

	.embed-loading {
		margin: 1.5rem 0;
	}
</style>
