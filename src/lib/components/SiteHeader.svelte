<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { app } from '#lib/app.svelte.ts';
	import { programsByCollege, specializationLabel } from '#lib/curriculum.ts';
	import Icon from './Icon.svelte';
	import ThemeToggle from './ThemeToggle.svelte';

	const groups = programsByCollege();
	const onApp = $derived(page.url.pathname === '/');
	let menu: HTMLDetailsElement | undefined = $state();

	function closeMenu(e: Event) {
		if (menu?.open && !menu.contains(e.target as Node)) menu.open = false;
	}
	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && menu?.open) {
			menu.open = false;
			menu.querySelector('summary')?.focus();
		}
	}
</script>

<svelte:window onclick={closeMenu} onkeydown={onKey} />

<header class="site-header">
	<div class="bar">
		<div class="brand">
			<a href={resolve('/')} aria-label="Elbi GradeSim home"><img src="/plumbob.svg" alt="" width="20" height="30" /></a>
			<span class="words">
				<a class="name" href={resolve('/')}>Elbi GradeSim</a>
				<a class="by family" href="https://www.uplb.tools/" target="_blank" rel="noopener"><img src="/uplb-tools.png" alt="" width="16" height="18" />by UPLB Tools</a>
			</span>
		</div>

		{#if onApp && app.ready && (app.hasData || app.blank || app.s.programPicked) && !app.needsProgram}
			<label class="program">
				<span class="program-label" aria-hidden="true">Program</span>
				<span class="visually-hidden">Your degree program</span>
				<select id="header-program" class="select" value={app.s.selectedProgram} onchange={(e) => app.selectProgram(e.currentTarget.value)}>
					{#each groups as g (g.college)}
						<optgroup label={g.name}>
							{#each g.programs as p (p.code)}
								<option value={p.code} disabled={!p.available}>{p.available ? p.name : `${p.name}, coming soon`}</option>
							{/each}
						</optgroup>
					{/each}
				</select>
			</label>
			{#if app.program.specializations}
				{@const specWord = specializationLabel(app.program)}
				<label class="program major">
					<span class="program-label" aria-hidden="true">{specWord}</span>
					<span class="visually-hidden">Your {specWord.toLowerCase()}</span>
					<select id="header-major" class="select" value={app.specialization ?? ''} onchange={(e) => app.setSpecialization(e.currentTarget.value)}>
						<option value="">Not chosen yet</option>
						{#each Object.entries(app.program.specializations) as [key, s] (key)}
							<option value={key}>{s.name}</option>
						{/each}
					</select>
				</label>
			{/if}
		{/if}

		<div class="tools">
			<ThemeToggle />
			<details class="menu" bind:this={menu}>
				<summary class="btn btn-ghost" aria-label="Menu">
					<Icon name="menu" />
					<span class="menu-word">Menu</span>
				</summary>
				<nav class="menu-pop" aria-label="Site">
					<a href={resolve('/')}>Grades</a>
					<a href={resolve('about/')}>About</a>
					<a href={resolve('curricula/')}>Checklists</a>
					<a href={resolve('install/')}>Get the extension</a>
					<a href={resolve('privacy/')}>Privacy</a>
					<a href={resolve('terms/')}>Terms</a>
					<hr />
					<a href="https://github.com/uplbtools/gradesim" rel="noopener" target="_blank">
						GitHub <Icon name="external" size={14} />
					</a>
					<a href="https://uplb.tools" rel="noopener" target="_blank">
						More from UPLB Tools <Icon name="external" size={14} />
					</a>
				</nav>
			</details>
		</div>
	</div>
</header>

<style>
	.brand a { text-decoration: none; }
	.family { display: inline-flex; align-items: center; gap: 4px; min-height: 24px; }
	.family img { object-fit: contain; }
	.site-header {
		position: sticky;
		top: 0;
		z-index: 50;
		background: color-mix(in srgb, var(--bg-page) 92%, transparent);
		backdrop-filter: blur(8px);
		border-bottom: 1px solid var(--border);
	}

	.bar {
		max-width: 1600px;
		margin: 0 auto;
		padding: 8px 16px;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		text-decoration: none;
		color: var(--ink);
	}

	.name {
		font-family: var(--font-display);
		font-weight: 800;
		font-size: 1.15rem;
	}

	.words {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.by {
		font-size: 0.8rem;
		color: var(--muted);
	}

	.program {
		order: 3;
		flex: 1 1 100%;
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.program-label {
		flex: none;
		font-size: 0.82rem;
		font-weight: 600;
		color: var(--muted);
	}

	.program .select {
		font-weight: 600;
		flex: 1 1 auto;
		min-width: 0;
	}

	.tools {
		margin-left: auto;
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.menu {
		position: relative;
	}

	.menu > summary {
		list-style: none;
	}

	.menu > summary::-webkit-details-marker {
		display: none;
	}

	.menu-pop {
		position: absolute;
		right: 0;
		top: calc(100% + 8px);
		width: 250px;
		display: flex;
		flex-direction: column;
		padding: 8px;
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-lg);
	}

	.menu-pop a {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		color: var(--ink);
		text-decoration: none;
	}

	.menu-pop a:hover {
		background: var(--brand-tint);
	}

	.menu-pop hr {
		width: 100%;
		margin: 4px 0;
		border: 0;
		border-top: 1px solid var(--border);
	}

	@media (max-width: 719px) {
		.site-header {
			position: static;
		}
	}

	@media (max-width: 479px) {
		.words {
			flex-direction: column;
			align-items: flex-start;
			gap: 0;
			line-height: 1.2;
		}

		.menu-word {
			display: none;
		}
	}

	@media (min-width: 720px) {
		.bar {
			padding: 8px 24px;
			flex-wrap: nowrap;
		}

		.brand,
		.tools {
			flex: none;
		}

		.program {
			order: 0;
			flex: 0 1 320px;
			min-width: 0;
		}

		.program.major {
			flex: 0 1 260px;
		}
	}
</style>
