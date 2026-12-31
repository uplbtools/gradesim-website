<script lang="ts">
	import { resolve } from '$app/paths';
	import FeedbackDialog from './FeedbackDialog.svelte';

	let feedbackDialog: FeedbackDialog | undefined = $state();
</script>

<footer class="site-footer">
	<div class="wrap">
		<nav aria-label="Footer">
			<a href={resolve('about/')}>About</a>
			<a href={resolve('curricula/')}>Checklists</a>
			<a href={resolve('install/')}>Get the extension</a>
			<a href={resolve('privacy/')}>Privacy</a>
			<a href={resolve('terms/')}>Terms</a>
			<button class="footer-btn" type="button" onclick={() => feedbackDialog?.open()}>Send feedback</button>
			<a href="https://github.com/uplbtools/gradesim" rel="noopener" target="_blank">GitHub</a>
			<a href="https://github.com/uplbtools/gradesim/discussions/categories/q-a" rel="noopener" target="_blank">Ask a question</a>
			<a href="https://crib.stimmie.dev" rel="noopener" target="_blank">The Crib Minecraft</a>
			<a href="https://freelance.stimmie.dev" rel="noopener" target="_blank">Stimmie's dev services</a>
		</nav>
		<p>A student project by <a href="https://uplb.tools" rel="noopener" target="_blank">UPLB Tools</a>. It isn't an official UPLB website. All GWA numbers, targets and graduation plans are unofficial estimates. Always confirm with the OUR or your adviser.</p>
	</div>
</footer>
<FeedbackDialog bind:this={feedbackDialog} />

<style>
	.site-footer {
		margin-top: 48px;
		padding: 20px 0 32px;
		border-top: 1px solid var(--border);
		font-size: 0.85rem;
		color: var(--muted);
	}

	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 16px;
		margin-bottom: 8px;
	}

	nav a,
	.footer-btn {
		display: inline-flex;
		align-items: center;
		min-height: 32px;
		color: var(--body);
	}

	.footer-btn {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}

	.footer-btn:hover {
		color: var(--brand);
	}
</style>
