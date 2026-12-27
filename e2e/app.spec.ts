import { expect, test } from '@playwright/test';
import { importFixture, open, openImport } from './helpers.ts';

test('first visit shows the sem GWA calculator immediately and offers AMIS import', async ({ page }) => {
	await open(page);
	await expect(page.getByRole('heading', { level: 1 })).toContainText('UP GWA calculator');
	await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
	await expect(page.getByTestId('quick-gwa')).toHaveText('?.????');

	await openImport(page);
	await expect(page.getByText('Your grades stay in this browser.')).toBeVisible();
	await expect(page.locator('#main').getByRole('link', { name: 'Get grades from AMIS' })).toHaveAttribute('href', /install\/$/);
	await expect(page.getByRole('button', { name: 'Load a file' })).toBeVisible();

	const ldJson = await page.locator('script[type="application/ld+json"]').textContent();
	expect(ldJson).toContain('"WebApplication"');
	expect(ldJson).toContain('"FAQPage"');
});

test('first visit opens the planner without grades and returns to the calculator', async ({ page }) => {
	await open(page);
	await page.getByRole('tab', { name: 'Planner', exact: true }).click();
	await expect(page.getByText('Pick your degree program')).toBeVisible();
	await page.getByRole('tab', { name: 'Grades', exact: true }).click();
	await expect(page.getByTestId('quick-gwa')).toBeVisible();
});

test('unknown URLs get the branded 404', async ({ page }) => {
	const res = await page.goto('/does-not-exist/');
	expect(res?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText("This page isn't here");
	await expect(page.getByRole('link', { name: 'Open GradeSim' })).toHaveAttribute('href', '/');
});

test('sports search distinguishes the two programs', async ({ page }) => {
	await page.goto('/curricula/');
	const search = page.getByRole('searchbox');
	await expect(async () => {
		await page.keyboard.press('Control+k');
		await expect(search).toBeFocused({ timeout: 500 });
	}).toPass({ timeout: 5000 });
	await search.fill('sports');
	await expect(page.locator('.college li')).toHaveCount(2);
	await expect(page.getByText('Bachelor of Sports Science')).toContainText('Checklist unavailable');
	await expect(page.getByRole('link', { name: /Sports Studies/ })).toBeVisible();
	await search.fill('BS Sports Science');
	await expect(page.locator('.college li')).toHaveCount(1);
});

test('curricula links to a checklist page with a link to plan it', async ({ page }) => {
	await page.goto('/curricula/');
	await page.getByRole('link', { name: 'BS Computer Science' }).click();
	await expect(page).toHaveURL(/\/curricula\/BS-Computer-Science\/$/);
	await expect(page.getByRole('cell', { name: 'Foundations of Computer Science' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Plan BS Computer Science in GradeSim' })).toHaveAttribute('href', /\?program=BSCS#planner$/);
});

test('theme toggle cycles and persists', async ({ page }) => {
	await open(page);
	const html = page.locator('html');
	const toggle = page.getByRole('button', { name: /theme/i });
	await toggle.click();
	await expect(html).toHaveAttribute('data-theme', 'light');
	await toggle.click();
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await open(page);
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await page.getByRole('button', { name: /theme/i }).click();
	await expect(html).not.toHaveAttribute('data-theme');
});

test('content pages and old trailing-slash URLs', async ({ page, request }) => {
	for (const path of ['/about/', '/install/', '/curricula/', '/privacy/', '/terms/']) {
		const res = await page.goto(path);
		expect(res?.status()).toBe(200);
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', `https://gradesim.uplb.tools${path}`);
	}
	const res = await request.get('/privacy', { maxRedirects: 0 });
	expect([301, 308]).toContain(res.status());
});

test('@phone the welcome screen links to AMIS import and install shows the phone bookmark', async ({ page }) => {
	await open(page);
	await openImport(page);
	const link = page.locator('#main').getByRole('link', { name: 'Get grades from AMIS' });
	await expect(link).toHaveAttribute('href', /install\/$/);
	await link.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Get your grades from AMIS');
	await expect(page.getByRole('button', { name: 'Copy the bookmark' })).toBeVisible();
	await expect(page.getByText('Add to Firefox')).toBeHidden();
});

test('the extension page leads with the store for this browser', async ({ page, browser }) => {
	await page.goto('/install/');
	await expect(page.getByText('Add to Chrome')).toBeVisible();
	await expect(page.getByText('Add to Firefox')).toBeHidden();
	await page.getByText('Other browsers').click();
	await expect(page.getByText('Add to Firefox')).toBeVisible();
	const safari = await browser.newContext({
		userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
	});
	const mac = await safari.newPage();
	await mac.goto('/install/');
	await expect(mac.getByRole('heading', { level: 1 })).toHaveText('Get your grades from AMIS');
	await expect(mac.getByText('Add to Chrome')).toBeHidden();
	await safari.close();
});

test('page counts carry a path and nothing after it', async ({ page }) => {
	await importFixture(page);
	const sent = await page.evaluate(() => {
		const calls = (window as unknown as { vaq: [string, unknown][] }).vaq.map((c) => [...c]);
		const clean = calls.find((c) => c[0] === 'beforeSend')![1] as (e: { url: string }) => { url: string };
		return {
			url: clean({ url: 'https://gradesim.uplb.tools/?program=BSCS#d=grades' }).url,
			paths: calls.filter((c) => c[0] === 'pageview').map((c) => (c[1] as { path: string }).path)
		};
	});
	expect(sent.url).toBe('https://gradesim.uplb.tools/');
	expect(sent.paths).toContain('/');
	expect(sent.paths).toContain('/tab/grades/');
});
