<script lang="ts">
	import { onDestroy } from 'svelte';
	import { app, download } from '#lib/app.svelte.ts';
	import { groupCourses } from '#lib/grades.ts';
	import { groupGWA, scholarFor, scholarHolds, simpleStanding } from '#lib/rules.ts';
	import { drawCard, shownGwa, type GwaShow, type SimpleGwaCardData } from '#lib/wrapped.ts';
	import Icon from './Icon.svelte';

	export interface SimpleGwaOverride {
		gwa: number;
		termLabel: string;
		standing: string;
		units?: number;
		courses?: number;
	}

	let { onClose, override }: { onClose?: () => void; override?: SimpleGwaOverride } = $props();

	let scope = $state('latest');
	let name = $state('');
	let show = $state<GwaShow>('full');
	let showUnits = $state(true);
	let preview = $state('');
	let busy = $state(false);
	let photoImage = $state<HTMLImageElement>();
	let photoUrl = '';
	let photoError = $state('');
	let photoLoading = $state(false);

	const shows: GwaShow[] = ['full', 'bc', 'bx', 'xc', 'xx'];
	const holds = $derived(scholarHolds(app.courses));
	const amis = $derived.by(() => {
		const s = app.s;
		if (s.source !== 'extension' || s.handEdited || Object.keys(s.removals).length || app.excluded.size || !s.fetchedAt) return '';
		return new Date(s.fetchedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
	});

	const termOptions = $derived.by(() => {
		return groupCourses(app.courses, 'term')
			.map((g) => {
				const stats = groupGWA(g.courses, app.excluded);
				if (!(stats.gwa > 0)) return null;
				const hasHold = holds.has(g.key);
				const scholar = scholarFor({ ...stats, hasHold });
				return {
					key: g.key,
					label: g.label,
					gwa: stats.gwa,
					units: stats.totalUnits,
					courses: stats.creditedCourses,
					hasFailOrInc: stats.hasFailOrInc,
					hasHold,
					scholar
				};
			})
			.filter((t): t is NonNullable<typeof t> => t !== null);
	});

	const selectedTerm = $derived((scope === 'latest' ? termOptions[0] : termOptions.find((t) => t.key === scope)) ?? null);

	const usingOverride = $derived(Boolean(override && !(app.gwa.gwa > 0)));

	const cardData: SimpleGwaCardData | null = $derived.by(() => {
		const program = app.needsProgram ? undefined : app.program.code;
		if (usingOverride && override) {
			const hasGwa = override.gwa > 0;
			const stand = hasGwa
				? simpleStanding('sem', override.gwa, { units: override.units ?? 0 })
				: { key: 'preview', label: 'Semester GWA', filled: 0, highlighted: false };
			return {
				mode: 'sem',
				gwa: hasGwa ? override.gwa.toFixed(4) : '?.????',
				show,
				termLabel: override.termLabel,
				standing: (hasGwa && override.standing) || stand.label,
				filled: stand.filled,
				highlighted: stand.highlighted,
				units: override.units ?? 0,
				courses: override.courses ?? 0,
				program
			};
		}
		if (selectedTerm) {
			const stand = simpleStanding('sem', selectedTerm.gwa, {
				units: selectedTerm.units,
				hasFailOrInc: selectedTerm.hasFailOrInc,
				hasHold: selectedTerm.hasHold
			});
			return {
				mode: 'sem',
				gwa: selectedTerm.gwa.toFixed(4),
				show,
				termLabel: selectedTerm.label,
				standing: stand.label,
				filled: stand.filled,
				highlighted: stand.highlighted,
				units: selectedTerm.units,
				courses: selectedTerm.courses,
				program,
				amis: amis || undefined
			};
		}
		if (!(app.gwa.gwa > 0)) return null;
		const stand = simpleStanding('overall', app.gwa.gwa, { units: app.gwa.totalUnits });
		return {
			mode: 'overall',
			gwa: app.gwa.gwa.toFixed(4),
			show,
			termLabel: 'Overall GWA',
			standing: stand.label,
			filled: stand.filled,
			highlighted: stand.highlighted,
			units: app.gwa.totalUnits,
			courses: app.gwa.totalCourses,
			program,
			amis: amis || undefined
		};
	});

	async function renderBlob(data: SimpleGwaCardData) {
		const canvas = document.createElement('canvas');
		await drawCard(canvas, { emoji: '', title: data.standing, value: data.gwa, subtitle: data.termLabel, message: '', frame: data.mode === 'sem' ? 'sem' : 'id', units: data.mode === 'sem' && showUnits ? data.units : undefined }, { name, year: '', course: data.program ?? '', show: data.show, amis: data.amis, photoImage });
		return new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
	}

	$effect(() => {
		const data = cardData;
		if (!data) {
			preview = '';
			return;
		}
		let gone = false;
		renderBlob(data).then((blob) => {
			if (!blob || gone) return;
			const next = URL.createObjectURL(blob);
			URL.revokeObjectURL(preview);
			preview = next;
		});
		return () => {
			gone = true;
		};
	});

	onDestroy(() => {
		if (preview) URL.revokeObjectURL(preview);
		if (photoUrl) URL.revokeObjectURL(photoUrl);
	});

	async function save() {
		if (!cardData) return;
		busy = true;
		try {
			const blob = await renderBlob(cardData);
			if (!blob) return;
			const slug = selectedTerm
				? selectedTerm.key.toLowerCase().replace(/[^a-z0-9]+/g, '-')
				: usingOverride
					? cardData.termLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')
					: 'overall';
			const filename = `elbi-gradesim-gwa-${slug}.png`;
			const file = new File([blob], filename, { type: 'image/png' });
			if (navigator.canShare?.({ files: [file] })) {
				await navigator.share({ files: [file], text: 'Make yours on gradesim.uplb.tools' }).catch(() => {});
			} else {
				download(filename, blob);
			}
		} finally {
			busy = false;
		}
	}

	async function loadBackground(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		photoError = '';
		if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
			photoError = 'Choose an image under 10 MB.';
			input.value = '';
			return;
		}
		photoLoading = true;
		const url = URL.createObjectURL(file);
		try {
			const image = new Image();
			image.src = url;
			await image.decode();
			if (photoUrl) URL.revokeObjectURL(photoUrl);
			photoUrl = url;
			photoImage = image;
		} catch {
			URL.revokeObjectURL(url);
			photoError = "This image couldn't be opened. Try a JPG or PNG.";
		} finally {
			photoLoading = false;
			input.value = '';
		}
	}

	function removeBackground() {
		if (photoUrl) URL.revokeObjectURL(photoUrl);
		photoUrl = '';
		photoImage = undefined;
		photoError = '';
	}
</script>

{#if cardData}
	<section class="story-card" aria-label="Simple GWA story card">
		<div class="story-head">
			<div>
				<h2 class="story-title">Shareable GWA card</h2>
			</div>
			{#if onClose}
				<button class="btn btn-secondary close-btn" type="button" onclick={onClose}>
					<Icon name="x" size={16} />Close
				</button>
			{/if}
		</div>
		<div class="story-body">
			{#if preview}
				<img
					class="story-preview"
					src={preview}
					alt={`${cardData.termLabel}, GWA ${shownGwa(cardData.gwa, cardData.show)}, ${cardData.standing}`}
				/>
			{:else}
				<div class="story-preview loading" role="img" aria-label="Drawing your story card"></div>
			{/if}
			<div class="story-controls">
				<label class="field">
					Name on the card
					<input class="input" type="text" maxlength="60" bind:value={name} />
				</label>
				{#if !usingOverride}
					<label class="field">
						What to show
						<select class="input" bind:value={scope}>
							<option value="latest">Latest sem</option>
							<option value="overall">Overall GWA</option>
							{#each termOptions as t (t.key)}
								<option value={t.key}>{t.label}</option>
							{/each}
						</select>
					</label>
				{/if}
				<label class="field">
					GWA on the card
					<select class="input" bind:value={show}>
						{#each shows as k (k)}
							<option value={k}>{shownGwa(cardData.gwa, k)}</option>
						{/each}
					</select>
				</label>
				{#if cardData.mode === 'sem'}
					<label class="check"><input type="checkbox" bind:checked={showUnits} />Show units on the card</label>
				{/if}
				<label class="field">Your photo
					<input class="input" type="file" accept="image/*" onchange={loadBackground} disabled={photoLoading} />
				</label>
				{#if photoImage}<button class="btn btn-secondary" type="button" disabled={photoLoading} onclick={removeBackground}>Remove photo</button>{/if}
				{#if photoError}<p role="alert">{photoError}</p>{/if}
				{#if photoLoading}<p role="status">Opening your photo</p>{/if}
				<button class="btn btn-primary" type="button" onclick={save} disabled={busy}>
					<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>
					<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M14 21v-8h2.7l.4-3H14V8.1c0-.9.3-1.5 1.5-1.5H17V3.9c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 4V10H8.4v3h2.5v8z"/></svg>
					{busy ? 'Making image' : 'Save story card'}
				</button>
				{#if !amis}
					<p class="muted small">Get your grades through the extension to add the From AMIS mark.</p>
				{/if}
			</div>
		</div>
	</section>
{/if}

<style>
	.story-card {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 16px;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-elevated);
	}

	@media (min-width: 720px) {
		.story-card {
			padding: 20px;
		}
	}

	.story-head {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 12px;
	}

	.story-title {
		font-size: 1rem;
		font-weight: 700;
	}


	@media (min-width: 900px) { .close-btn { display: none; } }

	.close-btn {
		flex-shrink: 0;
	}

	.story-body {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
	}

	.story-preview {
		width: min(240px, 100%);
		aspect-ratio: 9 / 16;
		border-radius: 16px;
		border: 1px solid var(--border);
		box-shadow: var(--shadow-md);
		background: #f7f3ee;
	}

	.story-preview.loading {
		display: block;
	}

	.story-controls {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.small {
		font-size: 0.84rem;
	}

	@media (min-width: 640px) {
		.story-body {
			flex-direction: row;
			align-items: flex-start;
			gap: 24px;
		}

		.story-preview {
			width: 220px;
			flex-shrink: 0;
		}

		.story-controls {
			max-width: 300px;
		}
	}
</style>
