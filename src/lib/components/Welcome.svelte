<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ExtensionError } from '#lib/bridge.ts';
	import FileButton from './FileButton.svelte';
	let { extension, extensionError, onExtension, onRetryExtension, onFile }: {
		extension: 'checking' | 'found' | 'empty' | 'missing';
		extensionError?: ExtensionError | null;
		onExtension: () => void;
		onRetryExtension: () => void;
		onFile: (file: File) => void;
	} = $props();
</script>
<div class="import-options">
	{#if extension === 'found'}
		<button class="btn btn-primary" type="button" onclick={onExtension}>Import from the extension</button>
	{:else if extension === 'empty'}
		<p>{extensionError === 'not-logged-in' ? "You're signed out of AMIS." : extensionError === 'amis-error' ? "AMIS didn't answer. Your saved grades haven't changed." : "The extension hasn't read your grades yet."} Open Grades on AMIS, then check again.</p>
		<a href="https://amis.uplb.edu.ph" target="_blank" rel="noopener" class="btn btn-secondary">Open AMIS</a>
		<button class="btn btn-secondary" type="button" onclick={onRetryExtension}>Check again</button>
	{:else if extension === 'checking'}<p role="status">Checking for AMIS grades…</p>
	{:else}<a href={resolve('install/')} class="btn btn-secondary">Get grades from AMIS</a>{/if}
	<FileButton label="Load a file" {onFile} />
	<p>Your grades stay in this browser.</p>
</div>

<style>
	.import-options { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding: 12px 0; }
	.import-options p { flex-basis: 100%; }
</style>
