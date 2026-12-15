<script lang="ts">
	let {
		title,
		description,
		ogTitle,
		ogDescription,
		keywords,
		path,
		image = 'og.jpg',
		imageAlt = 'Elbi GradeSim preview showing UP GWA calculator and UPLB graduation planner',
		jsonLd
	}: {
		title: string;
		description: string;
		ogTitle?: string;
		ogDescription?: string;
		keywords?: string;
		path: string;
		image?: string;
		imageAlt?: string;
		jsonLd?: Record<string, unknown>;
	} = $props();
	const socialTitle = $derived(ogTitle ?? title);
	const socialDescription = $derived(ogDescription ?? description);
	const url = $derived(`https://gradesim.uplb.tools${path}`);
	const imageUrl = $derived(`https://gradesim.uplb.tools/${image}`);
	const ldScript = $derived(
		jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}<` + '/script>' : ''
	);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	{#if keywords}<meta name="keywords" content={keywords} />{/if}
	<meta name="robots" content="index, follow" />
	<link rel="canonical" href={url} />
	<meta property="og:type" content="website" />
	<meta property="og:locale" content="en_PH" />
	<meta property="og:site_name" content="Elbi GradeSim by UPLB Tools" />
	<meta property="og:title" content={socialTitle} />
	<meta property="og:description" content={socialDescription} />
	<meta property="og:url" content={url} />
	<meta property="og:image" content={imageUrl} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={imageAlt} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={socialTitle} />
	<meta name="twitter:description" content={socialDescription} />
	<meta name="twitter:image" content={imageUrl} />
	<meta name="twitter:image:alt" content={imageAlt} />
	{#if ldScript}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- static JSON-LD schema serialized from app metadata -->
		{@html ldScript}
	{/if}
</svelte:head>
