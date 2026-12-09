import { expect, test } from 'vitest';
import vercel from '../../vercel.json' with { type: 'json' };

test('only /amis-planner permits AMIS framing while other routes stay SAMEORIGIN', () => {
	const rules = vercel.headers;
	const globalRule = rules.find((r) => r.source === '/((?!amis-planner/?$).*)');
	expect(globalRule).toBeDefined();
	expect(globalRule?.headers.find((h) => h.key === 'X-Frame-Options')?.value).toBe('SAMEORIGIN');

	const embedRule = rules.find((r) => r.source === '/amis-planner{/}?');
	expect(embedRule).toBeDefined();
	expect(embedRule?.headers.find((h) => h.key === 'X-Frame-Options')).toBeUndefined();
	expect(embedRule?.headers.find((h) => h.key === 'Content-Security-Policy')?.value).toContain(
		'frame-ancestors https://amis.uplb.edu.ph'
	);
});
