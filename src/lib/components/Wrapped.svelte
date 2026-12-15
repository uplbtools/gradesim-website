<script lang="ts">
	import { app, download } from '#lib/app.svelte.ts';
	import { bare, drawCard, shownGwa, wrappedData, wrappedPanels, type GwaShow } from '#lib/wrapped.ts';
	import Icon from './Icon.svelte';

	const sems = $derived(wrappedData(app.courses).semList);
	let pick = $state<number>();
	const panels = $derived(wrappedPanels(app.courses, app.needsProgram ? 155 : (app.program.totalUnitsRequired || 155), pick));
	let i = $state(0);
	let busy = $state(false);
	const p = $derived(panels[Math.min(i, panels.length - 1)]);

	let preview = $state('');
	let name = $state('');
	let show = $state<GwaShow>('none');
	let semShow = $state<GwaShow>('full');
	let semStyle = $state<'tin' | 'lunch' | 'simple'>('tin');
	let showUnits = $state(true);
	let idStyle = $state<'tin' | 'simple'>('tin');
	let photo = $state(true);
	let photoImage = $state<HTMLImageElement>();
	let photoError = $state('');
	let photoLoading = $state(false);
	const shows: GwaShow[] = ['none', 'xx', 'bx', 'xc', 'bc', 'full'];
	const amis = $derived.by(() => {
		const s = app.s;
		if (s.source !== 'extension' || s.handEdited || Object.keys(s.removals).length || !s.fetchedAt) return '';
		return new Date(s.fetchedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
	});
	const ordinal = ['1st', '2nd', '3rd'];
	const isSimple = $derived((p.frame === 'sem' && semStyle === 'simple') || (p.frame === 'id' && idStyle === 'simple'));
	const id = $derived.by(() => {
		const years = new Set(app.courses.map((c) => c.ay)).size;
		return {
			name: name.trim(),
			year: `${ordinal[years - 1] ?? `${years}th`} year`,
			course: app.needsProgram ? '' : app.program.code,
			show: p.frame === 'sem' ? semShow : show,
			amis,
			photo,
			photoImage,
			lunch: p.frame === 'sem' && semStyle === 'lunch',
			simple: isSimple
		};
	});
	const alt = $derived(
		[p.title, (p.frame === 'id' || p.frame === 'sem') && id.show !== 'none' ? `GWA ${shownGwa(p.value, id.show!)}` : '', amis && `from AMIS on ${amis}`, p.frame === 'sem' && showUnits && `${p.units} units`, ...(p.highlights ?? []).map((h) => `${bare(h.label)} ${h.name}, ${h.detail}`), isSimple ? 'simple GWA story card' : 'drawn on a picnic blanket']
			.filter(Boolean)
			.join(', ')
	);

	async function loadPhoto(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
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
			photoImage = image;
			photo = true;
		} catch {
			photoError = "This image couldn't be opened. Try a JPG or PNG.";
		} finally {
			URL.revokeObjectURL(url);
			input.value = '';
			photoLoading = false;
		}
	}

	async function card() {
		const canvas = document.createElement('canvas');
		const panel = p.frame === 'sem' && !showUnits ? { ...p, units: undefined } : p;
		await drawCard(canvas, panel, id);
		return new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
	}

	$effect(() => {
		if (!p.frame) {
			preview = '';
			return;
		}
		let gone = false;
		card().then((blob) => {
			if (!blob || gone) return;
			URL.revokeObjectURL(preview);
			preview = URL.createObjectURL(blob);
		});
		return () => {
			gone = true;
		};
	});

	async function save() {
		busy = true;
		try {
			const blob = await card();
			if (!blob) return;
			const name = `elbi-gradesim-wrapped-${i + 1}.png`;
			const file = new File([blob], name, { type: 'image/png' });
			if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: 'Make yours on gradesim.uplb.tools' }).catch(() => {});
			else download(name, blob);
		} finally {
			busy = false;
		}
	}
</script>

<div class="wrapped">
	{#snippet gwaPick(value: GwaShow, set: (v: GwaShow) => void)}
		<label class="field">GWA on the card
			<select class="input" {value} onchange={(e) => set(e.currentTarget.value as GwaShow)}>
				{#each shows as k (k)}<option value={k}>{k === 'none' ? 'Tier only' : shownGwa(p.value, k)}</option>{/each}
			</select>
		</label>
	{/snippet}
	{#if p.frame}
		{#if preview}
			<img class="frame" src={preview} {alt} />
		{:else}
			<div class="frame loading" role="img" aria-label="Drawing your card"></div>
		{/if}
	{:else}
		<article class="panel" aria-roledescription="slide" aria-label="Card {i + 1} of {panels.length}" aria-live="polite">
			<span class="emoji" aria-hidden="true">{p.emoji}</span>
			<h2 class="title">{p.title}</h2>
			{#if p.value}<p class="value">{p.value}</p>{/if}
			{#if p.subtitle}<p class="subtitle">{p.subtitle}</p>{/if}
			{#if p.badges?.length}
				<ul class="badges" aria-label="Grades you have collected">
					{#each p.badges as b (b.text)}<li class:special={b.special}>{b.text}</li>{/each}
				</ul>
			{/if}
			{#if p.highlights?.length}
				<ul class="highlights">
					{#each p.highlights as h (h.label)}
						<li><span class="hl-label">{h.label}</span><strong>{h.name}</strong><span>{h.detail}</span></li>
					{/each}
				</ul>
			{/if}
			<p class="message">{p.message}</p>
		</article>
	{/if}
	<div class="side">
	<div class="nav">
		<button class="btn btn-secondary" type="button" onclick={() => i--} disabled={i === 0} aria-label="Previous card ({i + 1} of {panels.length})"><Icon name="left" />Previous</button>
		<span class="count" aria-live="polite">{i + 1} of {panels.length}</span>
		<button class="btn btn-secondary" type="button" onclick={() => i++} disabled={i >= panels.length - 1} aria-label="Next card ({i + 1} of {panels.length})">Next<Icon name="right" /></button>
	</div>
	<button class="btn btn-primary save" type="button" onclick={save} disabled={busy || photoLoading}><Icon name="download" />{busy ? 'Making your image' : 'Save card'}</button>

	{#if p.frame}
		<div class="opts">
			{#if p.frame === 'sem'}
				<label class="field">Sem
					<select class="input" value={pick ?? sems.length - 1} onchange={(e) => (pick = Number(e.currentTarget.value))}>
						{#each sems as s, k (s.name)}<option value={k}>{s.name}</option>{/each}
					</select>
				</label>
				<label class="field">Card
					<select class="input" bind:value={semStyle}>
						<option value="tin">Tin</option>
						<option value="lunch">Lunch tray</option>
						<option value="simple">Simple</option>
					</select>
				</label>
				{#if !isSimple}
					<label class="field">Your name on the card<input class="input" bind:value={name} maxlength="40" autocomplete="name" /></label>
				{/if}
				{@render gwaPick(semShow, (v) => (semShow = v))}
				{#if !isSimple}
					<label class="check"><input type="checkbox" bind:checked={showUnits} />Show units on the card</label>
				{/if}
			{:else if p.frame === 'id'}
				<label class="field">Card
					<select class="input" bind:value={idStyle}>
						<option value="tin">Tin</option>
						<option value="simple">Simple</option>
					</select>
				</label>
				{#if !isSimple}
					<label class="field">Your name on the card<input class="input" bind:value={name} maxlength="40" autocomplete="name" /></label>
				{/if}
				{@render gwaPick(show, (v) => (show = v))}
			{/if}
			{#if p.frame !== 'id' && p.frame !== 'sem'}
				<label class="check"><input type="checkbox" bind:checked={photo} />Show my photo spot</label>
			{/if}
			{#if !isSimple}
				<label class="field">Your photo
					<input class="input" type="file" accept="image/*" onchange={loadPhoto} disabled={photoLoading} />
				</label>
				{#if photoImage}<button class="btn btn-secondary" type="button" disabled={photoLoading} onclick={() => { photoImage = undefined; photoError = '';  }}>Remove photo</button>{/if}
				{#if photoError}<p role="alert">{photoError}</p>{/if}
				<p class="muted" role="status">{photoLoading ? 'Opening your photo' : 'Your photo stays in this tab. It’s included when you save the card.'}</p>
			{/if}
			{#if p.frame && !amis}
				<p class="muted">Get your grades through the extension to add the From AMIS mark.</p>
			{/if}
		</div>
	{/if}
	</div>
</div>

<style>
	.wrapped {
		max-width: 460px;
		margin: 0 auto;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	@media (max-width: 899px) { .side { display: contents; } .opts { order: -2; } .nav { order: -3; } .save { order: 3; } }

	.side {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.panel {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 8px;
		min-height: 440px;
		padding: 32px 24px;
		border-radius: 24px;
		background: hsl(359, 76%, 27%);
		color: hsl(0, 0%, 100%);
		box-shadow: var(--shadow-md);
	}


	.frame {
		width: 100%;
		aspect-ratio: 9 / 16;
		border-radius: 24px;
		box-shadow: var(--shadow-md);
	}

	.loading {
		background: var(--brand-tint);
	}

	.emoji {
		font-size: 3.2rem;
		line-height: 1.2;
	}

	.title {
		color: hsl(9, 70%, 86%);
		font-size: 1.3rem;
	}

	.value {
		font-family: var(--font-display);
		font-weight: 800;
		font-size: 3.4rem;
		line-height: 1.05;
		font-variant-numeric: tabular-nums;
	}

	.subtitle {
		color: hsl(8, 50%, 93%);
	}

	.badges {
		list-style: none;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
		margin-top: 8px;
	}

	.badges li {
		padding: 4px 12px;
		border-radius: var(--radius-pill);
		background: hsl(0 0% 100% / 0.22);
		font-weight: 700;
	}

	.badges li.special {
		background: hsl(0 0% 100% / 0.1);
	}

	.highlights {
		list-style: none;
		padding: 0;
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-top: 8px;
	}

	.highlights li {
		display: flex;
		flex-direction: column;
		padding: 12px;
		border-radius: 12px;
		background: hsl(0 0% 100% / 0.12);
	}

	.hl-label {
		font-size: 0.8rem;
		color: hsl(9, 70%, 86%);
	}

	.message {
		margin-top: auto;
		padding-top: 12px;
		font-size: 0.98rem;
	}

	.opts {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding-top: 16px;
		border-top: 1px solid var(--border);
	}

	.nav {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.count {
		font-weight: 600;
		color: var(--muted);
	}

	/* On a wide screen the card fits the window height and the options sit beside it. */
	@media (min-width: 900px) {
		.wrapped {
			max-width: none;
			flex-direction: row;
			justify-content: center;
			align-items: flex-start;
			gap: 24px;
		}

		.frame,
		.panel {
			flex: none;
			width: clamp(280px, calc((100dvh - 280px) * 9 / 16), 460px);
		}

		.side {
			width: 320px;
		}
	}
</style>
