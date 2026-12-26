<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import '#lib/styles/tokens.css';
	import '#lib/styles/app.css';
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import SiteFooter from '#lib/components/SiteFooter.svelte';
	import TheCribOverlay from '#lib/components/TheCribOverlay.svelte';
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
	afterNavigate(() => window.va?.('pageview', { path: location.pathname }));
	const embedded = $derived(page.url.pathname === '/amis-planner/' || page.url.pathname === '/amis-planner');
</script>

{#if embedded}
	<main id="main" class="embedded-main" tabindex="-1">
		{@render children()}
	</main>
{:else}
	<a class="skip-link" href="#main">Skip to content</a>
	<SiteHeader />
	<main id="main" tabindex="-1">
		{@render children()}
	</main>
	<SiteFooter />
	<TheCribOverlay />
{/if}
