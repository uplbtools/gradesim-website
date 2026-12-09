<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { app } from '#lib/app.svelte.ts';
	import { programsByCollege } from '#lib/curriculum.ts';
	import type { ExtensionError } from '#lib/bridge.ts';
	import { inAppBrowser, installPath } from '#lib/browser.ts';
	import Icon from './Icon.svelte';
	import FileButton from './FileButton.svelte';
	import GradeEditor from './GradeEditor.svelte';
	import Notice from './Notice.svelte';
	import ThemedShot from './ThemedShot.svelte';

	const groups = programsByCollege();

	let {
		extension,
		extensionError = null,
		manual,
		onExtension,
		onRetryExtension,
		onFile,
		onManual
	}: {
		extension: 'checking' | 'found' | 'empty' | 'missing';
		extensionError?: ExtensionError | null;
		manual: boolean;
		onExtension: () => void;
		onRetryExtension: () => void;
		onFile: (f: File) => void;
		onManual: () => void;
	} = $props();

	let bookmark = $state(false);
	let inApp = $state(false);

	onMount(() => {
		bookmark = installPath(navigator.userAgent, navigator.maxTouchPoints) === 'bookmark';
		inApp = inAppBrowser(navigator.userAgent);
	});
</script>

<div class="welcome wrap">
	<div class="hero">
		<div class="copy" id="start">
			<h1>Your GWA, Latin honors and graduation plan</h1>
			<p class="lede">GradeSim computes your GWA the way UPLB does and plans the sems you have left.</p>

			<div class="start" class:waiting={extension === 'checking'}>
				{#if extension === 'found'}
					<button class="btn btn-primary btn-lg" type="button" onclick={onExtension}>
						<Icon name="plug" />Import from the extension
					</button>
					<p class="hint">The extension has read your AMIS grades in this browser. Import them here to calculate your GWA.</p>
				{:else if extension === 'empty'}
					<Notice tone={extensionError ? 'warn' : 'info'}>
						{#if extensionError === 'not-logged-in'}
							You're signed out of AMIS. Sign in, open Grades, then click Check again.
						{:else if extensionError === 'amis-error'}
							AMIS didn't answer the extension. Check that Grades loads on AMIS, then click Check again.
						{:else}
							The extension hasn't read your grades yet. Open Grades on AMIS in this browser, then click Check again.
						{/if}
					</Notice>
					<div class="empty-actions">
						<a class="btn btn-primary" href="https://amis.uplb.edu.ph" target="_blank" rel="noopener">
							Open AMIS <Icon name="external" size={16} />
						</a>
						<button class="btn btn-secondary" type="button" onclick={onRetryExtension}>Check again</button>
					</div>
				{:else}
					<div class="start-actions">
						{#if bookmark}
							<a class="btn btn-primary btn-lg" href="{resolve('install/')}#phone">Get my grades from AMIS</a>
						{:else}
							<a class="btn btn-primary btn-lg" href={resolve('install/')}>Get the extension</a>
						{/if}
						<button class="btn btn-secondary btn-lg" type="button" onclick={onManual} aria-expanded={manual}>
							<Icon name="pencil" />Enter grades by hand
						</button>
					</div>
					{#if inApp}
						<p class="hint">You're inside an app's browser. Open this page in Safari or Chrome to get your grades from AMIS.</p>
					{:else if bookmark}
						<p class="hint">This browser can't install the extension, so a bookmark brings your AMIS grades here.</p>
					{:else}
						<ol class="quick-steps">
							<li>Add the extension to the browser you use for AMIS.</li>
							<li>Sign in to AMIS and open Grades. The extension reads your grades there.</li>
							<li>Return to this page in the same browser. GradeSim imports your grades the first time.</li>
						</ol>
					{/if}
				{/if}
			</div>

			<div class="other">
				{#if extension === 'found' || extension === 'empty'}
					<div class="links">
						<button class="textbtn" type="button" onclick={onManual} aria-expanded={manual}>
							<Icon name="pencil" />Enter grades by hand
						</button>
					</div>
				{/if}
				<p class="hint">No grades yet? <a href={resolve('curricula/')}>See your program's checklist</a>.</p>
				<p class="hint returning">
					Returning user with a saved file?
					<FileButton label="Load backup" {onFile} quiet />
				</p>
			</div>

			<p class="privacy"><Icon name="shield" />Your grades stay in this browser.</p>
		</div>

		<figure class="shot">
			<ThemedShot
				name="planner-crop"
				alt="Part of the planner. The next sem lists the planned courses and the retake of a failed MATH 27."
				width={1086}
				height={798}
			/>
		</figure>
	</div>

	{#if manual}
		<section class="card manual" aria-labelledby="manual-title" {@attach (el) => el.scrollIntoView()}>
			<h2 id="manual-title">Add your first course</h2>
			<p class="muted">Pick your degree program and sem, then add each course. Your dashboard opens after the first one.</p>
			<div class="field manual-program">
				<label for="manual-program">Degree program</label>
				<select
					id="manual-program"
					class="select"
					value={app.needsProgram ? '' : app.s.selectedProgram}
					onchange={(e) => app.selectProgram(e.currentTarget.value)}
				>
					<option value="" disabled hidden>Pick your program</option>
					{#each groups as g (g.college)}
						<optgroup label={g.name}>
							{#each g.programs as p (p.code)}
								<option value={p.code} disabled={!p.available}>{p.available ? p.name : `${p.name}, coming soon`}</option>
							{/each}
						</optgroup>
					{/each}
				</select>
			</div>
			<GradeEditor />
		</section>
	{/if}

	<div class="features">
		<section class="feature">
			<div>
				<h2>Your GWA, counted the UPLB way</h2>
				<p>GradeSim weighs each grade by its units, leaves out HK and NSTP, and shows the GWA of every sem.</p>
			</div>
			<figure class="stage">
				<ThemedShot name="grades-phone" alt="The Grades tab. The GWA is 1.9773, and the 1st sem of AY 2024-25 lists four courses with their grades." width={680} height={1040} />
			</figure>
		</section>
		<section class="feature">
			<div>
				<h2>The grades you need for honors</h2>
				<p>Pick summa, magna, cum laude or your own target. GradeSim tells you the average you need on the units you have left.</p>
			</div>
			<figure class="stage">
				<ThemedShot name="target-phone" alt="The Target tab. Magna cum laude is picked, and the average needed on the 100 units left is 1.28." width={680} height={986} />
			</figure>
		</section>
		<section class="feature">
			<div>
				<h2>A plan for the sems you have left</h2>
				<p>The planner puts each course in the earliest sem its prerequisites and AMIS offerings allow. It shows what failing CHEM 18, a full section or a sem off does to your graduation. If you're shifting, pick your new program and credit the courses you already passed.</p>
			</div>
			<figure class="stage">
				<ThemedShot name="planner-phone" alt="The planner. Graduation is the 2nd sem of 2029, and the next sem lists six courses with the retake of MATH 27." width={680} height={1222} />
			</figure>
		</section>
		<section class="feature">
			<div>
				<h2>A card for your story</h2>
				<p>Wrapped draws your GWA and your best sem on a card you can save and post.</p>
			</div>
			<figure>
				<img class="card-shot" src="/screenshots/wrapped-card.jpg" alt="A Wrapped card. A tin on a picnic cloth holds an ID card and a GWA of 1.9773 with the words Honor roll." width="616" height="1095" loading="lazy" decoding="async" />
			</figure>
		</section>
	</div>

	<p class="again"><a class="btn btn-secondary btn-lg" href="#start">Add my grades</a></p>
</div>

<style>
	.welcome {
		padding-top: 32px;
	}

	.hero {
		display: grid;
		gap: 32px;
		align-items: center;
	}

	h1 {
		font-size: clamp(1.75rem, 1.1rem + 2.6vw, 2.75rem);
		max-width: 20ch;
	}

	.lede {
		margin-top: 14px;
		max-width: 60ch;
		font-size: 1.05rem;
	}

	.start {
		margin-top: 28px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
	}

	.start-actions,
	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
	}

	.quick-steps {
		margin: 2px 0 0;
		padding-left: 1.25rem;
		font-size: 0.9rem;
		color: var(--muted);
		display: flex;
		flex-direction: column;
		gap: 3px;
		max-width: 56ch;
	}

	.waiting {
		visibility: hidden;
	}

	.btn-lg {
		min-height: 52px;
		padding: 12px 22px;
		font-size: 1.05rem;
	}

	.hint {
		max-width: 60ch;
		font-size: 0.9rem;
		color: var(--muted);
	}

	.other {
		margin-top: 20px;
		padding-top: 14px;
		border-top: 1px solid var(--border);
		max-width: 60ch;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.returning {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		font-size: 0.85rem;
	}

	.returning :global(.textbtn) {
		min-height: 32px;
		padding: 2px 4px;
		font-size: 0.85rem;
		font-weight: 500;
		color: var(--muted);
	}

	.returning :global(.textbtn:hover) {
		color: var(--ink);
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 20px;
		margin: 0 0 2px -8px;
	}

	.manual-program {
		max-width: 450px;
		margin-bottom: 14px;
	}

	@media (max-width: 479px) {
		.links {
			flex-direction: column;
			align-items: flex-start;
		}
	}

	.privacy {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-top: 20px;
		font-size: 0.9rem;
		color: var(--body);
	}

	.privacy :global(.icon) {
		color: var(--ok);
	}

	.shot {
		margin: 0;
	}

	@media (max-width: 719px) {
		.shot {
			display: none;
		}
	}

	.features {
		display: grid;
		gap: 56px;
		margin-top: 72px;
	}

	.feature {
		display: grid;
		gap: 20px;
		align-items: center;
	}

	.feature h2 {
		font-size: clamp(1.3rem, 1rem + 1.4vw, 1.75rem);
		max-width: 22ch;
		text-wrap: balance;
	}

	.feature p {
		margin-top: 10px;
		max-width: 46ch;
	}

	.feature figure {
		margin: 0;
		width: 100%;
		max-width: 340px;
	}

	.feature .stage {
		max-width: 380px;
		max-height: 440px;
		padding: 24px 24px 0;
		overflow: hidden;
		border-radius: var(--radius-lg);
		background: hsl(359 76% 27%);
	}

	.stage :global(img) {
		border: 0;
		border-radius: var(--radius-md) var(--radius-md) 0 0;
		box-shadow: 0 12px 32px hsl(0 0% 0% / 0.35);
	}

	.card-shot {
		display: block;
		width: 100%;
		height: auto;
		border-radius: var(--radius-lg);
	}

	.again {
		margin: 56px 0 24px;
	}

	.copy {
		scroll-margin-top: 88px;
	}

	@media (min-width: 720px) {
		.features {
			gap: 88px;
			margin-top: 104px;
		}

		.feature {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 56px;
		}

		.feature figure {
			justify-self: center;
		}

		.feature:nth-child(even) figure {
			order: -1;
		}

		.again {
			margin-top: 88px;
		}
	}

	.manual {
		margin-top: 32px;
		scroll-margin-top: 76px;
	}

	.manual h2 {
		font-size: 1.15rem;
	}

	.manual > p {
		margin: 4px 0 12px;
	}

	@media (min-width: 960px) {
		.welcome {
			padding-top: 56px;
		}

		.hero {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
			gap: 56px;
		}
	}
</style>
