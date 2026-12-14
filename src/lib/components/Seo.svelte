<script lang="ts">
	let {
		title,
		description,
		path,
		image = 'og.jpg',
		imageAlt = 'Elbi GradeSim by UPLB Tools — UP GWA calculator for all UP campuses, with UPLB AMIS import and course planner',
		jsonLd
	}: {
		title: string;
		description: string;
		path: string;
		image?: string;
		imageAlt?: string;
		jsonLd?: Record<string, unknown>;
	} = $props();
	const url = $derived(`https://gradesim.uplb.tools${path}`);
	const imageUrl = $derived(`https://gradesim.uplb.tools/${image}`);
	const ldScript = $derived(
		jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}<` + '/script>' : ''
	);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<meta name="robots" content="index, follow" />
	<link rel="canonical" href={url} />
	<meta property="og:type" content="website" />
	<meta property="og:locale" content="en_PH" />
	<meta property="og:site_name" content="Elbi GradeSim by UPLB Tools" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content={imageUrl} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={imageAlt} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={imageUrl} />
	<meta name="twitter:image:alt" content={imageAlt} />
	{#if ldScript}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- static JSON-LD schema serialized from app metadata -->
		{@html ldScript}
	{/if}
</svelte:head>
