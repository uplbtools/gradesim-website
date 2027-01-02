import { expect, test } from '@playwright/test';
import { importFixture, open } from './helpers.ts';

test('Target tab computes required average for honors and supports custom targets', async ({ page }) => {
	await importFixture(page);
	await page.getByRole('tab', { name: 'Target', exact: true }).click();
	const panel = page.locator('#panel-whatif');
	await expect(panel).toContainText(/Average you need|Best GWA still possible/);
	await expect(panel).toContainText(/units left/);

	await panel.getByRole('radio', { name: /Summa Cum Laude/i }).check();
	await expect(panel).toContainText(/Summa cum laude/i);

	await panel.getByLabel('Custom target GWA').fill('1.60');
	await expect(panel).toContainText(/1\.60/);
});

test('Target tab handles clearing or typing invalid values in custom target without crashing', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (err) => errors.push(err.message));

	await importFixture(page);
	await page.getByRole('tab', { name: 'Target', exact: true }).click();
	const panel = page.locator('#panel-whatif');
	const input = panel.getByLabel('Custom target GWA');

	await input.fill('1.05');
	await expect(panel).toContainText(/1\.05/);

	await input.fill('');
	await expect(panel).not.toContainText('Use a GWA from 1.00 to 5.00.');

	for (const bad of ['e', '-', '.', '0', '9', 'abc']) {
		await input.fill(bad);
		await expect(panel.getByRole('status')).toHaveText('Use a GWA from 1.00 to 5.00.');
	}

	await input.fill('1.75');
	await expect(panel).toContainText(/Cum laude/i);
	expect(errors).toEqual([]);
});

test('Target tab prompts for a degree program when grades exist without one', async ({ page }) => {
	await open(page);
	await page.getByLabel('Course 1 grade').selectOption('1.25');
	await page.getByRole('button', { name: 'Save semester' }).click();
	await page.getByRole('tab', { name: 'Target', exact: true }).click();
	const prompt = page.locator('#panel-whatif').getByLabel('Pick your degree program');
	await expect(prompt).toBeVisible();
	await prompt.selectOption('BSCS');
	await expect(page.locator('#panel-whatif')).toContainText(/units left/);
});
