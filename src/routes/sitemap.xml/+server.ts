import { CHECKLISTS } from '#lib/curriculum.ts';

export const prerender = true;

const PAGES = ['', 'about/', 'install/', 'curricula/', 'privacy/', 'terms/'];

export const GET = () => {
	const paths = [...PAGES, ...Object.values(CHECKLISTS).flatMap((list) => list.map(([, slug]) => `curricula/${slug}/`))];
	const urls = paths.map((p) => `  <url><loc>https://gradesim.uplb.tools/${p}</loc></url>`).join('\n');
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
		{ headers: { 'Content-Type': 'application/xml' } }
	);
};
