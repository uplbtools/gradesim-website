<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import Seo from '#lib/components/Seo.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHead from '#lib/components/PageHead.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { BOOKMARKLET } from '#lib/bookmarklet.ts';
	import { inAppBrowser, installPath, type InstallPath } from '#lib/browser.ts';

	let copied = $state<boolean | 'failed'>(false);
	let path = $state<InstallPath | null>(null);
	let inApp = $state(false);

	onMount(() => {
		path = installPath(navigator.userAgent, navigator.maxTouchPoints);
		inApp = inAppBrowser(navigator.userAgent);
	});


	async function copyBookmarklet() {
		copied = await navigator.clipboard.writeText(BOOKMARKLET).then(
			() => true,
			() => 'failed' as const
		);
	}

	const stores = [
		{
			key: 'chrome',
			name: 'Chrome',
			logo: '/chrome.svg',
			href: 'https://chromewebstore.google.com/detail/elbi-gradesim-uplb-gwa-ca/mlhklblbhkikcmobmmajckjcbmdinldb',
			store: 'Chrome Web Store'
		},
		{
			key: 'firefox',
			name: 'Firefox',
			logo: '/firefox.svg',
			href: 'https://addons.mozilla.org/en-US/firefox/addon/elbi-gradesim/',
			store: 'Firefox Add-ons'
		},
		{
			key: 'edge',
			name: 'Edge',
			logo: '/edge.svg',
			href: 'https://microsoftedge.microsoft.com/addons/detail/elbi-gradesim-uplb-gwa-/ebiakebpglddgmkdehdjiadnjgkmgnga',
			store: 'Edge Add-ons'
		}
	];
	const mine = $derived(stores.filter((s) => s.key === path));
</script>

<Seo
	title="Install the Elbi GradeSim extension"
	description="Get the free Elbi GradeSim extension for Chrome, Firefox or Edge, or a bookmark for Safari and phones. Your AMIS grades stay on your device."
	path="/install/"
/>

{#snippet storeList(list: typeof stores)}
	<ul class="stores" class:one={list.length === 1}>
		{#each list as s (s.name)}
			<li>
				<a class="store card" href={s.href} rel="external noopener" target="_blank">
					<img src={s.logo} alt="" width="44" height="44" />
					<span>
						<strong>Add to {s.name}</strong>
						<span class="muted">{s.store}</span>
					</span>
					<Icon name="external" />
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet chromium()}
	<p class="also">
		<img src="/opera.svg" alt="" width="24" height="24" /><img src="/brave.svg" alt="" width="24" height="24" />
		<span>Opera, Brave and other Chromium browsers can install it from the Chrome Web Store.</span>
	</p>
{/snippet}

{#snippet afterInstalling()}
	<section class="prose steps">
		<h2>After installing</h2>
		<div class="tutorial-grid">
			<ol>
				<li>Use the same browser profile for AMIS and GradeSim.</li>
				<li>Sign in to <a href="https://amis.uplb.edu.ph" rel="noopener" target="_blank">AMIS</a> and open <strong>Grades</strong>. The extension reads them there, and you can retry with Refresh in the browser's Extensions menu.</li>
				<li>Return to <a href={resolve('/')}>GradeSim</a>. It imports your grades the first time. If you've already entered grades here, choose <strong>Import from the extension</strong> to replace them.</li>
				<li>Pick your degree program at the top of the Planner if it isn't set automatically.</li>
			</ol>
			<figure class="tutorial-video">
				<video
					controls
					playsinline
					preload="metadata"
					poster="/videos/extension-tutorial-poster.jpg"
					aria-label="37-second walkthrough: connect AMIS to Elbi GradeSim using the browser extension"
				>
					<source src="/videos/extension-tutorial.mp4" type="video/mp4" />
				</video>
				<figcaption class="muted">37-second walkthrough. Add the extension, open your AMIS grades, then return to GradeSim in the same browser profile.</figcaption>
			</figure>
		</div>
	</section>
{/snippet}

{#snippet bookmarkSteps()}
	<ol>
		<li>
			<button class="btn btn-secondary" type="button" onclick={copyBookmarklet}>{copied === true ? 'Copied' : 'Copy the bookmark'}</button>
			{#if copied === 'failed'}<span role="alert">Your browser blocked the copy. Allow clipboard access for this site, then try again.</span>{/if}
		</li>
		<li>Bookmark any page, edit the bookmark, name it gradesim and paste what you copied as its address.</li>
		<li>
			Log in to <a href="https://amis.uplb.edu.ph" rel="noopener" target="_blank">AMIS</a>, type gradesim in the address bar and choose the
			bookmark. GradeSim opens with your grades.
		</li>
	</ol>
{/snippet}

<div class="wrap" class:waiting={!path}>
	{#if path === 'bookmark'}
		<PageHead title="Get your grades from AMIS">
			This browser can't install the extension. A bookmark opens GradeSim with your AMIS grades, and they stay on your device.
		</PageHead>

		{#if inApp}
			<Notice tone="warn">You're inside an app's browser, which can't save bookmarks. Open this page in Safari or Chrome first.</Notice>
		{/if}

		<section class="prose steps" id="phone">
			{@render bookmarkSteps()}
			<p>No time for that? <a href={resolve('/')}>Enter your grades by hand</a>.</p>
		</section>

		<details class="more">
			<summary>On a laptop with Chrome, Firefox or Edge?</summary>
			{@render storeList(stores)}
			{@render chromium()}
			{@render afterInstalling()}
		</details>
	{:else}
		<PageHead title="Get the extension">
			The extension reads your grades in AMIS and passes them to this web app in the same browser. They stay on your device.
		</PageHead>

		{#if mine.length}
			{@render storeList(mine)}
			{#if path === 'chrome'}{@render chromium()}{/if}
			<details class="more">
				<summary>Other browsers</summary>
				{@render storeList(stores.filter((s) => s.key !== path))}
			</details>
		{:else}
			{@render storeList(stores)}
			{@render chromium()}
		{/if}

		{@render afterInstalling()}

		<section class="prose steps">
			<h2 id="phone">On a phone, or a computer that blocks extensions</h2>
			<p>
				Firefox for Android can install the extension from <a href={stores[1].href} rel="noopener" target="_blank">Firefox Add-ons</a>.
				Chrome and Safari on phones can't install extensions, and some school or office computers block them. A bookmark opens GradeSim with your grades there too.
			</p>
			{@render bookmarkSteps()}
		</section>
	{/if}
</div>

<style>
	.stores {
		list-style: none;
		padding: 0;
		margin-top: 20px;
		display: grid;
		gap: 12px;
	}

	.store {
		display: flex;
		align-items: center;
		gap: 16px;
		min-height: 80px;
		text-decoration: none;
		color: var(--ink);
		transition: border-color var(--transition-fast);
	}

	.store:hover {
		border-color: var(--brand);
		color: var(--ink);
	}

	.store > span {
		display: flex;
		flex-direction: column;
		flex: 1;
	}

	.store strong {
		font-size: 1.05rem;
	}

	.also {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 16px;
		color: var(--muted);
		font-size: 0.92rem;
	}

	.also span {
		margin-left: 6px;
	}

	.steps {
		margin-top: 8px;
	}

	.steps ol {
		padding-left: 1.25rem;
	}

	.steps li + li {
		margin-top: 0.4rem;
	}

	.tutorial-grid {
		display: grid;
		gap: 24px;
		align-items: start;
		margin-top: 12px;
	}

	.tutorial-video {
		margin: 0;
		max-width: 300px;
	}

	.tutorial-video video {
		display: block;
		width: 100%;
		aspect-ratio: 9 / 16;
		border-radius: var(--radius-md);
		border: 1px solid var(--border);
		background: var(--bg-card);
	}

	.tutorial-video figcaption {
		margin-top: 8px;
		font-size: 0.84rem;
		line-height: 1.4;
	}

	.waiting {
		visibility: hidden;
	}

	.more {
		margin-top: 20px;
	}

	.more summary {
		cursor: pointer;
		font-weight: 600;
	}

	@media (min-width: 720px) {
		.stores {
			grid-template-columns: repeat(3, 1fr);
		}

		.stores.one {
			grid-template-columns: minmax(0, 420px);
		}

		.tutorial-grid {
			grid-template-columns: minmax(0, 1fr) 280px;
			gap: 32px;
		}
	}
</style>
