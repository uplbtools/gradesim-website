import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const footer = readFileSync('src/lib/components/SiteFooter.svelte', 'utf8');

test.each(['https://crib.stimmie.dev', 'https://freelance.stimmie.dev'])('the footer links to %s', (href) => {
	expect(footer).toContain(`href="${href}"`);
});
